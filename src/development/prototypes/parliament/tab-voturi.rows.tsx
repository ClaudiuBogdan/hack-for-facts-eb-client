import type { ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { ArrowDown, ArrowUp, ThumbsDown, ThumbsUp } from 'lucide-react'
import { SignInToSeeMore } from '@/components/auth/sign-in-to-see-more'
import { usePagingGate, type PagingGateState } from '@/components/auth/use-paging-gate'
import { useParliamentVotesBrowse } from '@/features/parliament/hooks/use-parliament-data'
import { getOutcomeLabel, getVoteChamberLabel, toVoteDetailChamberParam } from '@/features/parliament/lib/formatting'
import { countedNoun, formatParliamentTotal } from '@/features/parliament/lib/list-surface-theme'
import { VOTE_KIND_CHIP_LABELS } from '@/features/parliament/lib/votes-filter-state'
import { HubPending } from '@/features/statistics/components/hub/hub-chrome'
import { isAuthRequired } from '@/lib/api/auth-required'
import { cn } from '@/lib/utils'
import type { ParliamentVoteSummary, ParliamentVotesSearch } from '@/schemas/parliament'
import { longDay, shortDay } from './tab-voturi.state'

/**
 * The votes list's rows in the front-door language: the main page's vote rows (title, thumbs in the voting
 * colours), with what a list needs beside them: the division's number, what was voted, the kind, abstentions and
 * those who did not vote.
 */

// ── the read ────────────────────────────────────────────────────────────────

export type VotesList = {
  readonly votes: readonly ParliamentVoteSummary[]
  /** What the filter matches, as the server counts it; capped at 10,000 (`totalEstimated`). */
  readonly total: number | undefined
  readonly totalEstimated: boolean
  readonly isLoading: boolean
  /** A refused next page is no failure: the rows stay and the sign-in control stands where "more" was. */
  readonly failed: boolean
  readonly hasMore: boolean
  readonly gate: PagingGateState
  readonly isLoadingMore: boolean
  readonly loadMore: () => void
  readonly retry: () => void
}

/** Today's read, as today's list makes it: the first page, then one page per ask, for a signed-in reader. */
export function useVotesList(search: ParliamentVotesSearch): VotesList {
  const query = useParliamentVotesBrowse(search)
  const votes = query.data?.pages.flatMap((page) => page.votes) ?? []
  const first = query.data?.pages[0]
  const gate = usePagingGate({ hasMore: query.hasNextPage, error: query.error })
  return {
    votes,
    total: first?.total,
    totalEstimated: first?.totalEstimated === true,
    isLoading: query.isLoading,
    failed: query.isError && !(isAuthRequired(query.error) && votes.length > 0),
    hasMore: query.hasNextPage,
    gate,
    isLoadingMore: query.isFetchingNextPage,
    loadMore: () => {
      if (gate === 'open') void query.fetchNextPage()
    },
    retry: () => void query.refetch(),
  }
}

// ── what a vote says ────────────────────────────────────────────────────────

/** A vote with no served date is given 1 January 1970 by the data layer; such a date is not printed. */
export function dayOf(vote: ParliamentVoteSummary): string | null {
  return vote.heldAt.startsWith('1970-01-01') ? null : vote.heldAt.slice(0, 10)
}

function sameText(left: string | undefined, right: string): boolean {
  return left !== undefined && left.trim().toLocaleLowerCase('ro') === right.trim().toLocaleLowerCase('ro')
}

/** What was voted and what kind of vote it was; a subject that only repeats the title, and „Neclasificat", are left out. */
function describe(vote: ParliamentVoteSummary): string[] {
  const out: string[] = []
  if (vote.voteSubject && !sameText(vote.voteSubject, vote.title)) out.push(vote.voteSubject)
  if (vote.kind && vote.kind !== 'unclassified' && !sameText(vote.voteSubject, VOTE_KIND_CHIP_LABELS[vote.kind])) out.push(VOTE_KIND_CHIP_LABELS[vote.kind])
  // A tie has no larger side to set in bold: the word says it.
  if (vote.outcome === 'egalitate') out.push(getOutcomeLabel(vote.outcome))
  return out
}

/** Abstentions and those who did not vote, in words, when the source counted any: a missing count is not a zero. */
function others(vote: ParliamentVoteSummary): string[] {
  const { abtinere, nuAVotat } = vote.tally
  const out: string[] = []
  if (abtinere !== undefined && abtinere > 0) out.push(`${String(abtinere)} ${countedNoun(abtinere, 'abținere', 'abțineri')}`)
  if (nuAVotat !== undefined && nuAVotat > 0) out.push(nuAVotat === 1 ? '1 nu a votat' : `${String(nuAVotat)} nu au votat`)
  return out
}

const published = (vote: ParliamentVoteSummary) => vote.outcome !== 'necunoscut'

/**
 * For and against as a thumb up and a thumb down in the voting colours (owner, 9 December 2026). The larger side
 * is set in bold and the smaller in grey, so the row needs no „Majoritate pentru" label: the two numbers say it.
 * The shape and the hidden word carry the meaning too, not the colour alone.
 */
export function Thumbs({ vote, className }: { readonly vote: ParliamentVoteSummary; readonly className?: string }) {
  if (!published(vote)) return <span className={cn('text-xs text-muted-foreground', className)}>Rezultat nepublicat</span>
  const lead = vote.outcome === 'adoptat' ? 'for' : vote.outcome === 'respins' ? 'against' : 'none'
  return (
    <span className={cn('grid grid-cols-2 gap-x-3 text-sm tabular-nums', className)}>
      <span className={cn('inline-flex items-center gap-1', lead === 'against' ? 'text-muted-foreground' : 'font-semibold text-foreground')}>
        <ThumbsUp aria-hidden="true" className="size-4 shrink-0 text-parliament-commons" />
        <span className="sr-only">pentru</span>
        {vote.tally.pentru}
      </span>
      <span className={cn('inline-flex items-center gap-1', lead === 'for' ? 'text-muted-foreground' : 'font-semibold text-foreground')}>
        <ThumbsDown aria-hidden="true" className="size-4 shrink-0 text-parliament-senate" />
        <span className="sr-only">împotrivă</span>
        {vote.tally.impotriva}
      </span>
    </span>
  )
}

/**
 * The whole tally as one thin bar: for, against, abstentions, did not vote, each as its share of the four. A
 * drawing of numbers the row prints, so it is hidden from screen readers.
 */
export function TallyBar({ vote, className }: { readonly vote: ParliamentVoteSummary; readonly className?: string }) {
  if (!published(vote)) return null
  const parts = [
    { key: 'for', value: vote.tally.pentru, tone: 'bg-parliament-commons' },
    { key: 'against', value: vote.tally.impotriva, tone: 'bg-parliament-senate' },
    { key: 'abstain', value: vote.tally.abtinere ?? 0, tone: 'bg-parliament-abstain' },
    { key: 'absent', value: vote.tally.nuAVotat ?? 0, tone: 'bg-muted-foreground/30' },
  ]
  const sum = parts.reduce((total, part) => total + part.value, 0)
  if (sum === 0) return null
  return (
    <span aria-hidden="true" className={cn('flex h-1 gap-px overflow-hidden', className)}>
      {parts.map((part) => (part.value > 0 ? <span key={part.key} className={part.tone} style={{ width: `${String((part.value / sum) * 100)}%` }} /> : null))}
    </span>
  )
}

function VoteLink({ vote, className, children }: { readonly vote: ParliamentVoteSummary; readonly className: string; readonly children: ReactNode }) {
  return (
    <Link to="/parlament/voturi/$chamber/$voteId" params={{ chamber: toVoteDetailChamberParam(vote.chamber), voteId: vote.voteId }} className={className} data-vote-row>
      {children}
    </Link>
  )
}

// Four lines on a phone, two beside the tally. Not `line-clamp-3`: the site's stylesheet has its own rule of that name outside the
// utilities layer, and it would win over the two-line clamp at every width.
const TITLE_CLASS = 'text-sm font-medium leading-snug text-foreground group-hover:underline group-hover:underline-offset-4'
const ROW_HOVER = 'transition-colors hover:bg-muted/40'

// ── the register row (variants A and C) ─────────────────────────────────────

/**
 * One vote in the register. From `sm`: the division's number, the title with what was voted under it (and the
 * abstentions and those who did not vote, in words), and the thumbs over the tally bar in a column of fixed
 * width, so they line up down the list. On a phone the title takes the whole width and the tally sits under it. `withDay` and `withChamber` are for a list with no day headings.
 */
export function RegisterRow({ vote, withDay = false, withChamber = false }: { readonly vote: ParliamentVoteSummary; readonly withDay?: boolean; readonly withChamber?: boolean }) {
  const day = dayOf(vote)
  const facts = [...(withDay ? [day ? shortDay(day) : 'dată nepublicată'] : []), ...(withChamber ? [getVoteChamberLabel(vote.chamber)] : []), ...describe(vote), ...others(vote)]
  const number = vote.divisionNumber
  return (
    <VoteLink vote={vote} className={cn('group grid grid-cols-1 gap-x-4 gap-y-1.5 px-1 py-3 sm:grid-cols-[2.5rem_minmax(0,1fr)_11rem] sm:py-2.5', ROW_HOVER)}>
      <span className="hidden pt-px text-xs tabular-nums leading-5 text-muted-foreground sm:block">
        {number !== undefined ? (
          <>
            <span className="sr-only">Divizare </span>
            {number}
          </>
        ) : null}
      </span>
      <span className="min-w-0">
        <span className={cn('line-clamp-4 sm:line-clamp-2', TITLE_CLASS)}>{vote.title}</span>
        {/* Under a day's heading the row does not print its day or chamber; a screen reader moving from link to link still hears them. */}
        {withDay && withChamber ? null : <span className="sr-only">{[withDay ? null : day ? shortDay(day) : 'dată nepublicată', withChamber ? null : getVoteChamberLabel(vote.chamber)].filter(Boolean).join(', ')}</span>}
        {facts.length > 0 || number !== undefined ? (
          <span className={cn('mt-0.5 block text-xs text-muted-foreground', facts.length === 0 && 'sm:hidden')}>
            {number !== undefined ? (
              <span className="sm:hidden">
                Divizare {number}
                {facts.length > 0 ? ' · ' : ''}
              </span>
            ) : null}
            {facts.join(' · ')}
          </span>
        ) : null}
      </span>
      <span className="flex min-w-0 items-center gap-x-4 sm:block">
        {/* A set width on a phone too, so the bars start on one line down the list. */}
        <Thumbs vote={vote} className="w-28 shrink-0 sm:w-full" />
        <TallyBar vote={vote} className="min-w-0 flex-1 sm:mt-1.5" />
      </span>
    </VoteLink>
  )
}

type Run<T> = { readonly key: string; readonly label: string; readonly items: T[] }

/** Splits a list into runs of neighbours that share a key: the list's own order is kept, nothing is re-sorted. */
function runs<T>(items: readonly T[], keyOf: (item: T) => string, labelOf: (item: T) => string): Run<T>[] {
  const out: Run<T>[] = []
  for (const item of items) {
    const key = keyOf(item)
    const last = out[out.length - 1]
    if (last && last.key === key) last.items.push(item)
    else out.push({ key, label: labelOf(item), items: [item] })
  }
  return out
}

const RULED_LIST = 'divide-y divide-border/70'
/** A day's heading stays under the pinned section bar while its votes scroll. */
const DAY_HEAD_CLASS = 'sticky top-12 z-10 border-b bg-background/95 px-1 py-2 text-sm font-semibold text-foreground backdrop-blur'
const CHAMBER_HEAD_CLASS = 'px-1 pb-1 pt-3 text-xs font-medium text-muted-foreground'

/**
 * A day's votes under the chamber that voted them: runs of neighbours, in the order the server gave them.
 * `counted` adds each chamber's size when more than one voted that day; true only when the whole day is on screen.
 */
export function ChamberSections({ votes, byChamber, counted = false }: { readonly votes: readonly ParliamentVoteSummary[]; readonly byChamber: boolean; readonly counted?: boolean }) {
  if (!byChamber) {
    return (
      <ol className={cn(RULED_LIST, 'border-b border-border/70')}>
        {votes.map((vote) => (
          <li key={vote.voteId}>
            <RegisterRow vote={vote} />
          </li>
        ))}
      </ol>
    )
  }
  const sections = runs(
    votes,
    (vote) => vote.chamber,
    (vote) => getVoteChamberLabel(vote.chamber),
  )
  return (
    <>
      {sections.map((chamber, position) => (
        <div key={`${chamber.key}-${String(position)}`}>
          <h3 className={CHAMBER_HEAD_CLASS}>
            {chamber.label}
            {counted && sections.length > 1 ? <span className="font-normal tabular-nums">{` · ${String(chamber.items.length)} ${countedNoun(chamber.items.length, 'vot', 'voturi')}`}</span> : null}
          </h3>
          <ol className={cn(RULED_LIST, 'border-y border-border/70')}>
            {chamber.items.map((vote) => (
              <li key={vote.voteId}>
                <RegisterRow vote={vote} />
              </li>
            ))}
          </ol>
        </div>
      ))}
    </>
  )
}

/**
 * The register: votes under their day, and within a day under the chamber that voted, so neither is repeated on
 * every row. Built from the rows on screen only, in the order the server gave them. `byChamber` is off when the
 * list is narrowed to one chamber (the page already says which).
 *
 * A day's heading carries no count: a count is a claim that the day is complete, and that needs the calendar's
 * coverage read (the day-by-day design makes it, and marks a day not confirmed yet).
 */
export function VoteRegister({ votes, byChamber }: { readonly votes: readonly ParliamentVoteSummary[]; readonly byChamber: boolean }) {
  const days = runs(
    votes,
    (vote) => dayOf(vote) ?? 'fara-data',
    (vote) => {
      const day = dayOf(vote)
      return day ? longDay(day) : 'Dată nepublicată'
    },
  )
  return (
    <div className="space-y-6">
      {days.map((day, index) => (
        <section key={`${day.key}-${String(index)}`} aria-label={day.label}>
          <h2 className={DAY_HEAD_CLASS}>{day.label}</h2>
          <ChamberSections votes={day.items} byChamber={byChamber} />
        </section>
      ))}
    </div>
  )
}

/** The same rows with no headings, each saying its day and chamber: for an order that is not by date. */
export function VoteRows({ votes, withChamber }: { readonly votes: readonly ParliamentVoteSummary[]; readonly withChamber: boolean }) {
  return (
    <ol className={cn(RULED_LIST, 'border-y border-border/70')}>
      {votes.map((vote) => (
        <li key={vote.voteId}>
          <RegisterRow vote={vote} withDay withChamber={withChamber} />
        </li>
      ))}
    </ol>
  )
}

// ── the table (variant B) ───────────────────────────────────────────────────

const TABLE_COLUMNS = 'lg:grid-cols-[5.75rem_minmax(0,1fr)_3.75rem_4.25rem_3.75rem_4.25rem] lg:gap-x-3'

function Figure({ value, lead, children }: { readonly value: number | undefined; readonly lead: boolean; readonly children: ReactNode }) {
  return (
    <span className={cn('inline-flex items-center gap-1 tabular-nums lg:justify-end', lead ? 'font-semibold text-foreground' : 'text-foreground/80')}>
      {children}
      {value === undefined ? (
        <>
          <span aria-hidden="true">—</span>
          <span className="sr-only">nepublicat</span>
        </>
      ) : (
        value
      )}
    </span>
  )
}

/**
 * The votes as a table of four counts. From `lg` it is a ruled grid under a pinned header (date, vote, for,
 * against, abstentions, did not vote); a date is printed once and left blank on the rows that share it. Below
 * `lg` each vote is a title, a line of facts and the four counts with their names.
 */
export function VoteTable({
  votes,
  withChamber,
  newestFirst,
  onToggleOrder,
}: {
  readonly votes: readonly ParliamentVoteSummary[]
  readonly withChamber: boolean
  /** `undefined` when the order is not by date: the header then only names the column. */
  readonly newestFirst: boolean | undefined
  readonly onToggleOrder: () => void
}) {
  const Arrow = newestFirst === false ? ArrowUp : ArrowDown
  return (
    <div>
      <div className={cn('sticky top-12 z-10 hidden items-end border-b bg-background/95 px-1 py-2 text-xs text-muted-foreground backdrop-blur lg:grid', TABLE_COLUMNS)}>
        <button type="button" onClick={onToggleOrder} className="-my-2 inline-flex min-h-9 items-center gap-1 text-left hover:text-foreground" aria-label={newestFirst === false ? 'Data, de la cea mai veche: arată întâi cele mai recente' : 'Data, de la cea mai recentă: arată întâi cele mai vechi'}>
          Data
          {newestFirst === undefined ? null : <Arrow aria-hidden="true" className="size-3.5" />}
        </button>
        <span>Vot</span>
        <span className="text-right">Pentru</span>
        <span className="text-right">Împotrivă</span>
        <span className="text-right">Abțineri</span>
        <span className="text-right">Nu au votat</span>
      </div>
      <ol className={cn(RULED_LIST, 'border-b border-border/70 max-lg:border-t')}>
        {votes.map((vote, index) => {
          const day = dayOf(vote)
          const previous = index > 0 ? dayOf(votes[index - 1]!) : undefined
          const dayText = day ? shortDay(day) : 'dată nepublicată'
          const facts = [...(withChamber ? [getVoteChamberLabel(vote.chamber)] : []), ...(vote.divisionNumber !== undefined ? [`Divizare ${String(vote.divisionNumber)}`] : []), ...describe(vote)]
          const lead = vote.outcome === 'adoptat' ? 'for' : vote.outcome === 'respins' ? 'against' : 'none'
          return (
            <li key={vote.voteId}>
              <VoteLink vote={vote} className={cn('group grid grid-cols-1 gap-y-1.5 px-1 py-3 lg:items-baseline lg:py-2', TABLE_COLUMNS, ROW_HOVER)}>
                <span className="hidden text-xs tabular-nums text-muted-foreground lg:block">{index === 0 || day !== previous ? dayText : <span className="sr-only">{dayText}</span>}</span>
                <span className="min-w-0">
                  <span className={cn('line-clamp-4 lg:line-clamp-2', TITLE_CLASS)}>{vote.title}</span>
                  <span className="mt-0.5 block text-xs text-muted-foreground">
                    <span className="lg:hidden">
                      {dayText}
                      {facts.length > 0 ? ' · ' : ''}
                    </span>
                    {facts.join(' · ')}
                  </span>
                </span>
                {published(vote) ? (
                  <span className="flex flex-wrap gap-x-4 gap-y-1 text-sm lg:contents">
                    <Figure value={vote.tally.pentru} lead={lead !== 'against'}>
                      <ThumbsUp aria-hidden="true" className="size-4 shrink-0 text-parliament-commons lg:hidden" />
                      <span className="sr-only">pentru</span>
                    </Figure>
                    <Figure value={vote.tally.impotriva} lead={lead !== 'for'}>
                      <ThumbsDown aria-hidden="true" className="size-4 shrink-0 text-parliament-senate lg:hidden" />
                      <span className="sr-only">împotrivă</span>
                    </Figure>
                    <Figure value={vote.tally.abtinere} lead={false}>
                      <span className="text-xs text-muted-foreground lg:sr-only">Abțineri</span>
                    </Figure>
                    <Figure value={vote.tally.nuAVotat} lead={false}>
                      <span className="text-xs text-muted-foreground lg:sr-only">Nu au votat</span>
                    </Figure>
                  </span>
                ) : (
                  <span className="text-xs text-muted-foreground lg:col-span-4 lg:text-right">Rezultat nepublicat</span>
                )}
              </VoteLink>
            </li>
          )
        })}
      </ol>
    </div>
  )
}

// ── states and the foot ─────────────────────────────────────────────────────

export function ListPending({ rows = 12 }: { readonly rows?: number }) {
  return (
    <div aria-busy="true" aria-label="Se încarcă voturile">
      <HubPending rows={rows} className="space-y-3" />
    </div>
  )
}

const QUIET_BUTTON = 'inline-flex min-h-11 items-center rounded-sm border px-3 text-sm font-medium text-foreground transition-colors hover:bg-muted sm:min-h-9'

/** A failed read says so and offers the retry: it never reads as „no votes". */
export function ListFailed({ onRetry }: { readonly onRetry: () => void }) {
  return (
    <div role="alert" className="space-y-3 border-y border-border/70 py-6 text-sm text-muted-foreground">
      <p className="font-medium text-foreground">Lista voturilor nu a putut fi încărcată.</p>
      <p>Nu putem spune că nu există rezultate cât timp citirea datelor a eșuat.</p>
      <button type="button" onClick={onRetry} className={QUIET_BUTTON}>
        Încearcă din nou
      </button>
    </div>
  )
}

export function ListEmpty({ onClear, children }: { readonly onClear?: (() => void) | undefined; readonly children?: ReactNode }) {
  return (
    <div className="space-y-3 border-y border-border/70 py-6 text-sm text-muted-foreground">
      <p className="font-medium text-foreground">Niciun vot nu corespunde căutării.</p>
      <p>{children ?? 'Încearcă un alt titlu, un alt interval de date sau mai puține filtre.'}</p>
      {onClear ? (
        <button type="button" onClick={onClear} className={QUIET_BUTTON}>
          Șterge filtrele
        </button>
      ) : null}
    </div>
  )
}

/**
 * The line that closes the list: how much of it is on screen, and the way to more. An anonymous reader has the
 * first page; the shared sign-in control then stands where „more" would be.
 */
export function ListFoot({ list }: { readonly list: VotesList }) {
  const shown = list.votes.length
  return (
    <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-sm text-muted-foreground" data-votes-count>
        {list.total === undefined ? (
          <>
            <span className="font-semibold text-foreground">{shown}</span> {countedNoun(shown, 'vot', 'voturi')}
            {list.hasMore ? ', mai există și altele' : ''}
          </>
        ) : list.total === shown && !list.totalEstimated ? (
          <>
            <span className="font-semibold text-foreground">{formatParliamentTotal(list.total)}</span> {countedNoun(list.total, 'vot', 'voturi')}
          </>
        ) : (
          <>
            <span className="font-semibold text-foreground">{shown}</span> din <span className="font-semibold text-foreground">{formatParliamentTotal(list.total, list.totalEstimated)}</span> {countedNoun(list.total, 'vot', 'voturi')}
          </>
        )}
      </p>
      {list.gate === 'sign-in' || list.gate === 'renew' ? (
        <SignInToSeeMore state={list.gate} />
      ) : list.hasMore ? (
        <button type="button" onClick={list.loadMore} disabled={list.isLoadingMore || list.gate !== 'open'} className={cn(QUIET_BUTTON, 'disabled:opacity-50')}>
          {list.isLoadingMore ? 'Se încarcă…' : 'Încarcă mai multe voturi'}
        </button>
      ) : null}
    </div>
  )
}
