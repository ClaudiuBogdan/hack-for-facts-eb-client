import type { ReactNode } from 'react'
import type { MessageDescriptor } from '@lingui/core'
import { msg, plural, t } from '@lingui/core/macro'
import { useLingui } from '@lingui/react/macro'
import { Link } from '@tanstack/react-router'
import { ThumbsDown, ThumbsUp } from 'lucide-react'
import { SignInToSeeMore } from '@/components/auth/sign-in-to-see-more'
import { HubPending } from '@/features/statistics/components/hub/hub-chrome'
import { cn } from '@/lib/utils'
import type { ParliamentVoteSummary, VoteKind } from '@/schemas/parliament'
import type { VotesRegisterList } from '../hooks/use-votes-register'
import { useParliamentLocale } from '../hooks/use-parliament-locale'
import { getRecordTitle, toVoteDetailChamberParam } from '../lib/formatting'
import { PARLIAMENT_UNDER_BAR_TOP_CLASS } from '../lib/parliament-bar'
import { withParliamentSiteKeys } from '../lib/parliament-list-address'
import { registerDays, repeatsTitle, tallyLead, voteClock, voteDay } from '../lib/votes-register'
import { formatCount, formatRegisterDay, formatShortDay, formatVotesTotal, votesNoun } from '../lib/votes-register-format'
import { ChamberMark } from './chamber-mark'
import { ListLaterPageFailed } from './list-later-page-failed'

/**
 * The votes list's rows in design A, the register by day (owner, 9 Dec 2026): the main page's vote row (title, thumbs
 * in the voting colours) with what a list needs beside it: the division's number, the time the chamber printed, what
 * was voted, the kind, abstentions and those who did not vote. Day and chamber are said once, as headings.
 */

// ── what a vote says ────────────────────────────────────────────────────────

/** A kind on one vote, in the singular. „Neclasificat" is not printed on a row (the filter still offers it). */
const KIND_ON_ROW: Readonly<Record<Exclude<VoteKind, 'unclassified'>, MessageDescriptor>> = {
  legislative: msg({ message: 'Proiect de lege', context: 'vote kind' }),
  amendment: msg`Amendament`,
  procedural: msg`Procedură`,
  chamber_decision: msg({ message: 'Hotărâre', context: 'vote kind' }),
  attendance: msg({ message: 'Prezență', context: 'vote kind' }),
}

const CHAMBER_NAME: Readonly<Record<ParliamentVoteSummary['chamber'], MessageDescriptor>> = {
  camera: msg`Camera Deputaților`,
  senat: msg`Senat`,
  comun: msg`Camerele reunite`,
}

function useVoteFacts(vote: ParliamentVoteSummary, { withDay, withChamber }: { readonly withDay: boolean; readonly withChamber: boolean }): string[] {
  const { i18n } = useLingui()
  const locale = useParliamentLocale()
  const day = voteDay(vote)
  const clock = voteClock(vote)
  const out: string[] = []
  if (withDay) {
    const dayText = day ? formatShortDay(day, locale) : t`fără dată publicată`
    out.push(day && clock ? `${dayText}, ${clock}` : dayText)
  } else if (clock) {
    out.push(t`ora ${clock}`)
  }
  if (withChamber) out.push(i18n._(CHAMBER_NAME[vote.chamber]))
  if (vote.voteSubject && !repeatsTitle(vote.voteSubject, vote.title)) out.push(vote.voteSubject)
  if (vote.kind && vote.kind !== 'unclassified') {
    const kind = i18n._(KIND_ON_ROW[vote.kind])
    if (!repeatsTitle(vote.voteSubject, kind)) out.push(kind)
  }
  // A tie has no larger side to set in bold: the word says it.
  if (tallyLead(vote) === 'tie') out.push(t`Egalitate`)
  // Abstentions and those who did not vote, when there were any (the bar draws them too).
  const { abtinere, nuAVotat } = vote.tally
  if (abtinere !== undefined && abtinere > 0) out.push(plural(abtinere, { one: '# abținere', few: '# abțineri', other: '# de abțineri' }))
  if (nuAVotat !== undefined && nuAVotat > 0) out.push(plural(nuAVotat, { one: '# nu a votat', few: '# nu au votat', other: '# nu au votat' }))
  return out
}

/**
 * For and against as a thumb up and a thumb down in the voting colours (owner, 9 Dec 2026). The larger side is set in
 * bold and the smaller in grey, so the row needs no result word: the two numbers say it. The side comes from the
 * served tally relation, never from the old `outcome`. A vote whose counts the source never published says so and
 * prints no zeroes.
 */
export function VoteThumbs({ vote, className }: { readonly vote: ParliamentVoteSummary; readonly className?: string }) {
  const lead = tallyLead(vote)
  if (lead === 'unpublished') return <span className={cn('text-xs text-muted-foreground', className)}>{t`Rezultat nepublicat`}</span>
  return (
    <span className={cn('grid grid-cols-2 gap-x-3 text-sm tabular-nums', className)} data-tally-lead={lead}>
      <span className={cn('inline-flex items-center gap-1', lead === 'against' ? 'text-muted-foreground' : 'font-semibold text-foreground')}>
        <ThumbsUp aria-hidden="true" className="size-4 shrink-0 text-parliament-commons" />
        <span className="sr-only">{t({ message: 'pentru', context: 'vote tally: in favour' })} </span>
        {vote.tally.pentru}
      </span>
      <span className={cn('inline-flex items-center gap-1', lead === 'for' ? 'text-muted-foreground' : 'font-semibold text-foreground')}>
        <ThumbsDown aria-hidden="true" className="size-4 shrink-0 text-parliament-senate" />
        <span className="sr-only">{t({ message: 'împotrivă', context: 'vote tally: against' })} </span>
        {vote.tally.impotriva}
      </span>
    </span>
  )
}

/**
 * The whole tally as one thin bar: for, against, abstentions, did not vote, each as its share of the four. A drawing of
 * numbers the row prints, so it is hidden from screen readers.
 */
export function VoteTallyBar({ vote, className }: { readonly vote: ParliamentVoteSummary; readonly className?: string }) {
  if (tallyLead(vote) === 'unpublished') return null
  const parts = [
    { key: 'for', value: vote.tally.pentru, tone: 'bg-parliament-commons' },
    { key: 'against', value: vote.tally.impotriva, tone: 'bg-parliament-senate' },
    { key: 'abstain', value: vote.tally.abtinere ?? 0, tone: 'bg-parliament-abstain' },
    { key: 'absent', value: vote.tally.nuAVotat ?? 0, tone: 'bg-muted-foreground/30' },
  ]
  const sum = parts.reduce((total, part) => total + part.value, 0)
  if (sum === 0) return null
  return (
    <span aria-hidden="true" className={cn('flex h-1 gap-px overflow-hidden', className)} data-votes-tally-bar>
      {parts.map((part) => (part.value > 0 ? <span key={part.key} className={part.tone} style={{ width: `${String((part.value / sum) * 100)}%` }} /> : null))}
    </span>
  )
}

// Four lines on a phone, two beside the tally. Not `line-clamp-3`: the site's stylesheet has its own rule of that name
// outside the utilities layer, and it would win over the two-line clamp at every width.
const TITLE_CLASS = 'text-sm font-medium leading-snug text-foreground group-hover:underline group-hover:underline-offset-4'
const ROW_HOVER = 'transition-colors hover:bg-muted/40'

/**
 * One vote. From `sm`: the division's number, the title with one grey line under it, and the thumbs over the tally bar
 * in a column of fixed width, so they line up down the list. On a phone the title takes the whole width and the tally
 * sits under it. `withDay` and `withChamber` are for rows with no day heading (a search, an order by identifier).
 */
export function VoteRegisterRow({ vote, withDay = false, withChamber = false }: { readonly vote: ParliamentVoteSummary; readonly withDay?: boolean; readonly withChamber?: boolean }) {
  const { i18n } = useLingui()
  const locale = useParliamentLocale()
  const facts = useVoteFacts(vote, { withDay, withChamber })
  const number = vote.divisionNumber
  const day = voteDay(vote)
  // Under a day's heading the row does not print its day or chamber; a screen reader moving from link to link still hears them.
  const hidden = [withDay ? null : day ? formatShortDay(day, locale) : t`fără dată publicată`, withChamber ? null : i18n._(CHAMBER_NAME[vote.chamber])].filter(Boolean).join(', ')
  return (
    <Link
      to="/parlament/voturi/$chamber/$voteId"
      params={{ chamber: toVoteDetailChamberParam(vote.chamber), voteId: vote.voteId }}
      search={withParliamentSiteKeys({}) as never}
      className={cn('group grid grid-cols-1 gap-x-4 gap-y-1.5 px-1 py-3 sm:grid-cols-[2.5rem_minmax(0,1fr)_11rem] sm:py-2.5', ROW_HOVER)}
      data-vote-row
    >
      <span className="hidden pt-px text-xs tabular-nums leading-5 text-muted-foreground sm:block">
        {number !== undefined ? (
          <>
            <span className="sr-only">{t`Divizare`} </span>
            {number}
          </>
        ) : null}
      </span>
      <span className="min-w-0">
        <span className={cn('line-clamp-4 sm:line-clamp-2', TITLE_CLASS)}>{getRecordTitle(vote)}</span>
        {hidden ? <span className="sr-only">, {hidden}</span> : null}
        {facts.length > 0 || number !== undefined ? (
          <span className={cn('mt-0.5 block text-xs text-muted-foreground', facts.length === 0 && 'sm:hidden')}>
            {number !== undefined ? (
              <span className="sm:hidden">
                {t`Divizare ${number}`}
                {facts.length > 0 ? ' · ' : ''}
              </span>
            ) : null}
            {facts.join(' · ')}
          </span>
        ) : null}
      </span>
      <span className="flex min-w-0 items-center gap-x-4 sm:block">
        {/* A set width on a phone too, so the bars start on one line down the list. */}
        <VoteThumbs vote={vote} className="w-28 shrink-0 sm:w-full" />
        <VoteTallyBar vote={vote} className="min-w-0 flex-1 sm:mt-1.5" />
      </span>
    </Link>
  )
}

const RULED_LIST = 'divide-y divide-border/70'
/** A day's heading stays under the pinned section bar while its votes scroll. */
const DAY_HEAD_CLASS = cn('sticky z-10 border-b bg-background/95 px-1 py-2 text-sm font-semibold text-foreground backdrop-blur', PARLIAMENT_UNDER_BAR_TOP_CLASS)
const CHAMBER_HEAD_CLASS = 'px-1 pb-1 pt-3'

function VoteList({ votes, withDay = false, withChamber = false, className }: { readonly votes: readonly ParliamentVoteSummary[]; readonly withDay?: boolean; readonly withChamber?: boolean; readonly className?: string }) {
  return (
    <ol className={cn(RULED_LIST, className)}>
      {votes.map((vote) => (
        <li key={vote.voteId}>
          <VoteRegisterRow vote={vote} withDay={withDay} withChamber={withChamber} />
        </li>
      ))}
    </ol>
  )
}

/**
 * The register: the votes under their day, and within a day under the chamber that voted (its neutral mark), so
 * neither is repeated on every row. Built from the rows on screen only, in the server's order. `byChamber` is off when
 * the list is narrowed to one chamber (the buttons above say which).
 *
 * A day's heading carries no count: a count claims the day is complete, and most recent days are not confirmed yet.
 */
export function VoteRegister({
  votes,
  byChamber,
  headingLevel = 2,
}: {
  readonly votes: readonly ParliamentVoteSummary[]
  readonly byChamber: boolean
  /** The days' level: 3 under a band's own `h2` (the main page); the chambers' is one below. The list keeps 2. */
  readonly headingLevel?: 2 | 3
}) {
  const locale = useParliamentLocale()
  const days = registerDays(votes)
  const DayHeading = headingLevel === 3 ? 'h3' : 'h2'
  const ChamberHeading = headingLevel === 3 ? 'h4' : 'h3'
  return (
    <div className="space-y-6" data-votes-register>
      {days.map((day, index) => {
        const label = day.day ? formatRegisterDay(day.day, locale) : t`Fără dată publicată`
        const headingId = `voturi-zi-${day.key}-${String(index)}`
        return (
          <section key={`${day.key}-${String(index)}`} aria-labelledby={headingId}>
            <DayHeading id={headingId} className={DAY_HEAD_CLASS}>
              {label}
            </DayHeading>
            {byChamber ? (
              day.chambers.map((run, position) => (
                <div key={`${run.chamber}-${String(position)}`}>
                  <ChamberHeading className={CHAMBER_HEAD_CLASS}>
                    <ChamberMark chamber={run.chamber} className="text-xs font-medium text-muted-foreground" />
                  </ChamberHeading>
                  <VoteList votes={run.votes} className="border-y border-border/70" />
                </div>
              ))
            ) : (
              <VoteList votes={day.chambers.flatMap((run) => run.votes)} className="border-b border-border/70" />
            )}
          </section>
        )
      })}
    </div>
  )
}

/** The rows with no headings, each saying its day and chamber: under a search, or an order that is not by date. */
export function VoteRows({ votes, withChamber }: { readonly votes: readonly ParliamentVoteSummary[]; readonly withChamber: boolean }) {
  return <VoteList votes={votes} withDay withChamber={withChamber} className="border-y border-border/70" />
}

// ── states and the foot ─────────────────────────────────────────────────────

const QUIET_BUTTON = 'inline-flex min-h-11 items-center rounded-sm border px-3 text-sm font-medium text-foreground transition-colors hover:bg-muted sm:min-h-9'

export function VotesListPending() {
  return (
    <div aria-busy="true" aria-label={t`Se încarcă voturile`}>
      <HubPending rows={12} className="space-y-3" />
    </div>
  )
}

/** A failed read says so and offers the retry: it never reads as „no votes". */
export function VotesListFailed({ onRetry }: { readonly onRetry: () => void }) {
  return (
    <div role="alert" className="space-y-3 border-y border-border/70 py-6 text-sm text-muted-foreground">
      <p className="font-medium text-foreground">{t`Lista voturilor nu a putut fi încărcată.`}</p>
      <p>{t`Nu putem spune că nu există rezultate cât timp citirea datelor a eșuat.`}</p>
      <button type="button" onClick={onRetry} className={QUIET_BUTTON}>
        {t`Încearcă din nou`}
      </button>
    </div>
  )
}

export function VotesListEmpty({ onClear }: { readonly onClear: (() => void) | undefined }) {
  return (
    <div className="space-y-3 border-y border-border/70 py-6 text-sm text-muted-foreground">
      <p className="font-medium text-foreground">{t`Niciun vot nu corespunde căutării.`}</p>
      <p>{t`Încearcă un alt titlu, un alt interval de date sau mai puține filtre.`}</p>
      {onClear ? (
        <button type="button" onClick={onClear} className={QUIET_BUTTON}>
          {t`Șterge filtrele`}
        </button>
      ) : null}
    </div>
  )
}

/**
 * The line that closes the list: how much of it is on screen, and the way to more. An anonymous reader has the first
 * page; the shared sign-in control then stands where „more" would be.
 */
export function VotesListFoot({ list }: { readonly list: VotesRegisterList }) {
  const locale = useParliamentLocale()
  const shown = list.votes.length
  const shownText = formatCount(shown, locale)
  let summary: ReactNode
  if (list.total === undefined) {
    summary = list.hasMore ? t`${shownText} ${votesNoun(shown)}, mai există și altele` : `${shownText} ${votesNoun(shown)}`
  } else if (list.total === shown && !list.totalEstimated) {
    summary = `${shownText} ${votesNoun(shown)}`
  } else {
    const totalText = formatVotesTotal(list.total, list.totalEstimated, locale)
    const noun = votesNoun(list.total)
    summary = t`${shownText} din ${totalText} ${noun}`
  }
  return (
    <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-sm text-muted-foreground" data-votes-count>
        {summary}
      </p>
      {list.gate === 'sign-in' || list.gate === 'renew' ? (
        <SignInToSeeMore state={list.gate} />
      ) : list.laterPageFailed ? (
        <ListLaterPageFailed onRetry={list.retryLaterPage} isRetrying={list.isLoadingMore} />
      ) : list.hasMore ? (
        <button type="button" onClick={list.loadMore} disabled={list.isLoadingMore || list.gate !== 'open'} className={cn(QUIET_BUTTON, 'disabled:opacity-50')}>
          {list.isLoadingMore ? t`Se încarcă…` : t`Încarcă mai multe voturi`}
        </button>
      ) : null}
    </div>
  )
}
