import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { plural, t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { ArrowRight, Check, ListFilter } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { VoteThumbs } from '@/features/parliament/components/votes-register-rows'
import { useParliamentLocale } from '@/features/parliament/hooks/use-parliament-locale'
import { PARLIAMENT_ROW_CLASS, PARLIAMENT_ROWS_CLASS } from '@/features/parliament/lib/parliament-main-theme'
import { withParliamentSiteKeys } from '@/features/parliament/lib/parliament-list-address'
import { toVoteDetailChamberParam } from '@/features/parliament/lib/formatting'
import { HUB_CAPTION_CLASS, HubLoadError, HubPending } from '@/features/statistics/components/hub/hub-chrome'
import { cn } from '@/lib/utils'
import { byTurns, foldRomanian, listOf, shortDay, type SittingModel, type SittingMomentKind, type SittingSpeaker } from './stenogram-sitting.model'

/**
 * The sitting's panels, shared by both variants: the agenda (printed headings, or the Chamber's published plan), the
 * day's votes, the course of the sitting, and who spoke. Each says what its join is: a heading is the transcript's
 * own; the plan and the votes are "same day, same chamber", never "debated here".
 */

const QUIET_NOTE = 'mt-2 text-xs leading-relaxed text-muted-foreground'
const JUMP_ROW = 'group grid w-full grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-3 px-1 py-2 text-left transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'

type Jump = (position: number) => void

function turnsLabel(count: number): string {
  return plural(count, { one: '# luare de cuvânt', few: '# luări de cuvânt', other: '# de luări de cuvânt' })
}

// ── the agenda ───────────────────────────────────────────────────────────────

/** The headings the transcript printed: jumps. Under a filter, only the sections that still hold a selected speaker. */
function PrintedAgenda({ model, onJump, limit }: { readonly model: SittingModel; readonly onJump: Jump; readonly limit?: number }) {
  const [open, setOpen] = useState(false)
  const entries = model.toc
  const shown = open || limit === undefined ? entries : entries.slice(0, limit)
  if (entries.length === 0) return <p className={QUIET_NOTE}>{t`Niciun punct al stenogramei nu conține vorbitorii selectați.`}</p>
  return (
    <>
      <ol className={cn('mt-2', PARLIAMENT_ROWS_CLASS)}>
        {shown.map((entry, index) => (
          <li key={entry.segmentKey}>
            <button type="button" className={JUMP_ROW} onClick={() => onJump(entry.position)}>
              <span className="line-clamp-2 min-w-0 text-sm text-foreground">
                <span className="mr-1.5 text-xs tabular-nums text-muted-foreground">{index + 1}.</span>
                <span className="group-hover:underline group-hover:underline-offset-4">{entry.label}</span>
              </span>
              <span className="whitespace-nowrap text-xs tabular-nums text-muted-foreground">{entry.speechCount}</span>
            </button>
          </li>
        ))}
      </ol>
      {limit !== undefined && entries.length > limit ? (
        <button type="button" onClick={() => setOpen(!open)} className="mt-2 inline-flex min-h-9 items-center text-sm font-medium text-foreground underline-offset-4 hover:underline">
          {open ? t`Mai puține` : plural(entries.length, { one: 'Punctul', few: 'Toate cele # puncte', other: 'Toate cele # de puncte' })}
        </button>
      ) : null}
      <p className={QUIET_NOTE}>{t`Titlurile tipărite în stenogramă; cifra din dreapta: luările de cuvânt de sub fiecare.`}</p>
    </>
  )
}

/** The Chamber's published agenda for the day: a plan, with the days it covers, never "what was debated". */
function PlannedAgenda({ model, limit, dense }: { readonly model: SittingModel; readonly limit: number; readonly dense: boolean }) {
  const locale = useParliamentLocale()
  const plan = model.plannedAgenda
  if (!plan) return null
  const days = listOf(
    plan.days.map((day) => shortDay(day, locale)),
    locale,
  )
  const points = model.agendaPoints?.points.slice(0, limit) ?? []
  return (
    <>
      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
        {plan.link === 'exact' ? t`Ordinea de zi publicată pentru ${days}, legată de această ședință de sursă.` : t`Planul publicat pentru ${days}, aceeași zi și cameră; nu spune ce s-a dezbătut în această ședință.`}
      </p>
      {points.length > 0 ? (
        <ol className={cn('mt-2', PARLIAMENT_ROWS_CLASS)}>
          {points.map((point) => (
            <li key={point.agendaItemKey} className="grid grid-cols-[2rem_minmax(0,1fr)] gap-x-2 px-1 py-2">
              <span className="text-xs tabular-nums text-muted-foreground">{point.numberText ?? ''}</span>
              <span className="min-w-0 text-sm leading-snug text-foreground">
                {point.billLabel ? <span className="font-medium">{point.billLabel} </span> : null}
                <span className={cn(dense ? 'line-clamp-1' : 'line-clamp-2', 'text-muted-foreground')}>{point.titleText ?? ''}</span>
              </span>
            </li>
          ))}
        </ol>
      ) : model.agendaPoints === undefined ? (
        <HubPending rows={2} className="mt-2" />
      ) : null}
      <Link
        to="/parlament/agenda/$agendaKey"
        params={{ agendaKey: plan.agendaKey }}
        search={withParliamentSiteKeys({}) as never}
        className="mt-2 inline-flex min-h-9 items-center gap-1 text-sm font-medium text-foreground underline-offset-4 hover:underline"
      >
        {plural(plan.itemCount, { one: 'Ordinea de zi · # punct', few: 'Ordinea de zi · # puncte', other: 'Ordinea de zi · # de puncte' })}
        <ArrowRight aria-hidden="true" className="size-3.5" />
      </Link>
    </>
  )
}

export function AgendaBlock({ model, onJump, limit, dense = false, headingLevel = 2 }: { readonly model: SittingModel; readonly onJump: Jump; readonly limit: number; readonly dense?: boolean; readonly headingLevel?: 2 | 3 }) {
  const Heading = headingLevel === 2 ? 'h2' : 'h3'
  const printed = model.fullToc.length > 0
  return (
    <div>
      <Heading className={HUB_CAPTION_CLASS}>{printed ? t`Punctele din stenogramă` : t`Pe ordinea de zi`}</Heading>
      {printed ? (
        <PrintedAgenda model={model} onJump={onJump} limit={limit} />
      ) : model.plannedAgenda ? (
        <PlannedAgenda model={model} limit={limit} dense={dense} />
      ) : model.agendaRead.isPending ? (
        <HubPending rows={3} className="mt-2" />
      ) : (
        <p className={QUIET_NOTE}>
          {model.session?.chamber === 'camera_deputatilor'
            ? t`Stenograma nu tipărește titluri de puncte și nu avem o ordine de zi publicată pentru această zi.`
            : t`Stenograma nu tipărește titluri de puncte. Ordinea de zi a Senatului nu este preluată.`}
        </p>
      )}
    </div>
  )
}

// ── the day's votes ──────────────────────────────────────────────────────────

export function VotesBlock({ model, limit, headingLevel = 2 }: { readonly model: SittingModel; readonly limit: number; readonly headingLevel?: 2 | 3 }) {
  const Heading = headingLevel === 2 ? 'h2' : 'h3'
  const read = model.votesRead
  const date = model.session?.sessionDate
  if (!read.enabled || !model.voteChamber || !date) return null
  const shown = model.dayVotes.slice(0, limit)
  const total = read.total ?? model.dayVotes.length
  return (
    <div>
      <Heading className={cn(HUB_CAPTION_CLASS, 'flex flex-wrap items-baseline gap-x-2')}>
        {t`Voturi în plen în aceeași zi`}
        {read.total !== undefined && read.total > 0 ? <span className="text-xs font-normal tabular-nums text-muted-foreground">{read.total}</span> : null}
      </Heading>
      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{t`Aceeași zi și aceeași cameră; sursa nu leagă voturile de stenogramă.`}</p>
      {read.isError ? (
        <div className="mt-2">
          <HubLoadError onRetry={read.retry} />
        </div>
      ) : read.isPending ? (
        <HubPending rows={2} className="mt-2" />
      ) : shown.length === 0 ? (
        <p className={QUIET_NOTE}>{t`Nu avem voturi pentru această zi. Registrul voturilor nu acoperă toți anii, așa că lipsa lor nu înseamnă că nu s-a votat.`}</p>
      ) : (
        <ol className={cn('mt-2', PARLIAMENT_ROWS_CLASS)}>
          {shown.map((vote) => (
            <li key={vote.voteId}>
              <Link
                to="/parlament/voturi/$chamber/$voteId"
                params={{ chamber: toVoteDetailChamberParam(vote.chamber), voteId: vote.voteId }}
                search={withParliamentSiteKeys({}) as never}
                className={PARLIAMENT_ROW_CLASS}
              >
                <span className="line-clamp-2 min-w-0 text-sm leading-snug text-foreground group-hover:underline group-hover:underline-offset-4">{vote.title}</span>
                <VoteThumbs vote={vote} className="w-24 shrink-0" />
              </Link>
            </li>
          ))}
        </ol>
      )}
      {total > shown.length ? (
        <Link
          to="/parlament/voturi"
          search={withParliamentSiteKeys({ chamber: model.voteChamber, from: date, to: date }) as never}
          className="mt-2 inline-flex min-h-9 items-center gap-1 text-sm font-medium text-foreground underline-offset-4 hover:underline"
        >
          {plural(total, { one: 'Votul zilei', few: 'Toate cele # voturi ale zilei', other: 'Toate cele # de voturi ale zilei' })}
          <ArrowRight aria-hidden="true" className="size-3.5" />
        </Link>
      ) : null}
    </div>
  )
}

// ── the course of the sitting ────────────────────────────────────────────────

export function MomentsBlock({ model, onJump }: { readonly model: SittingModel; readonly onJump: Jump }) {
  if (model.moments.length === 0 || model.filterActive) return null
  return (
    <div>
      <h2 className={HUB_CAPTION_CLASS}>{t`Desfășurarea`}</h2>
      <ol className={cn('mt-2', PARLIAMENT_ROWS_CLASS)}>
        {model.moments.map((moment) => (
          <li key={moment.position}>
            <button type="button" className="group grid w-full grid-cols-[2.75rem_minmax(0,1fr)] gap-x-2 px-1 py-2 text-left transition-colors hover:bg-muted/40" onClick={() => onJump(moment.position)}>
              <span className="text-xs font-semibold tabular-nums text-foreground">{moment.time ?? ''}</span>
              <span className="line-clamp-2 text-sm leading-snug text-muted-foreground group-hover:text-foreground">{moment.label}</span>
            </button>
          </li>
        ))}
      </ol>
      <p className={QUIET_NOTE}>{t`Din notele stenogramei; orele sunt doar cele de început și de sfârșit, singurele tipărite.`}</p>
    </div>
  )
}

function momentWord(kind: SittingMomentKind): string {
  switch (kind) {
    case 'start':
      return t`începutul ședinței`
    case 'pause':
      return t`pauză`
    case 'chair':
      return t`schimbare la conducere`
    case 'end':
      return t`sfârșitul ședinței`
  }
}

/** The course in one row, for a head: the printed times where there are any, each a jump to its note. */
export function MomentsStrip({ model, onJump }: { readonly model: SittingModel; readonly onJump: Jump }) {
  if (model.moments.length === 0 || model.filterActive) return null
  return (
    <div className="mt-6 print:hidden">
      <h2 className="text-xs font-medium text-muted-foreground">{t`Desfășurarea, din notele stenogramei`}</h2>
      <ol className="mt-1.5 flex flex-wrap items-stretch gap-x-1 gap-y-1">
        {model.moments.map((moment, index) => (
          <li key={moment.position} className="flex items-center gap-1">
            {index > 0 ? <span aria-hidden="true" className="h-px w-4 bg-border" /> : null}
            <button
              type="button"
              onClick={() => onJump(moment.position)}
              className="inline-flex min-h-9 items-baseline gap-1.5 rounded-sm border px-2.5 py-1 text-sm transition-colors hover:bg-muted/60"
            >
              {moment.time ? <span className="font-semibold tabular-nums text-foreground">{moment.time}</span> : null}
              <span className="text-muted-foreground">{momentWord(moment.kind)}</span>
            </button>
          </li>
        ))}
      </ol>
    </div>
  )
}

// ── who spoke ────────────────────────────────────────────────────────────────

/**
 * One speaker. `filter`: the row IS the filter (pressed = only their turns are read). `jump`: the row goes to their
 * first turn on screen, and a small toggle at its end filters.
 */
function SpeakerRow({ model, speaker, max, mode, onJump }: { readonly model: SittingModel; readonly speaker: SittingSpeaker; readonly max: number; readonly mode: 'filter' | 'jump'; readonly onJump: Jump }) {
  const on = model.speakerSelection.includes(speaker.name)
  const width = `${String(Math.max(4, Math.round((speaker.count / Math.max(max, 1)) * 100)))}%`
  const detail = speaker.group ?? (speaker.guest ? t`invitat` : undefined)
  const body = (
    <>
      <span aria-hidden="true" className={cn('absolute inset-y-1 left-0', on ? 'bg-foreground/15' : 'bg-foreground/[0.06]')} style={{ width }} />
      <span className="relative flex min-w-0 items-center gap-1.5">
        {mode === 'filter' ? (
          <span aria-hidden="true" className={cn('flex size-4 shrink-0 items-center justify-center rounded-[3px] border', on ? 'border-foreground bg-foreground text-background' : 'border-border')}>
            {on ? <Check className="size-3" /> : null}
          </span>
        ) : null}
        {mode === 'filter' ? (
          <span className="min-w-0">
            <span className="block truncate text-sm font-medium text-foreground">{speaker.name}</span>
            {detail ? <span className="block truncate text-xs text-muted-foreground">{detail}</span> : null}
          </span>
        ) : (
          // A rail row is one line: the name, then the group in grey, so eight speakers fit beside the first screen.
          <span className="min-w-0 truncate text-sm">
            <span className="font-medium text-foreground">{speaker.name}</span>
            {detail ? <span className="text-xs text-muted-foreground"> {detail}</span> : null}
          </span>
        )}
      </span>
      <span className="relative text-sm font-semibold tabular-nums text-foreground">
        {speaker.count}
        <span className="sr-only"> {turnsLabel(speaker.count)}</span>
      </span>
    </>
  )
  if (mode === 'filter') {
    return (
      <button type="button" aria-pressed={on} onClick={() => model.toggleSpeaker(speaker.name)} className={cn('relative', JUMP_ROW, 'items-center py-1.5')}>
        {body}
      </button>
    )
  }
  const target = model.firstVisibleTurn(speaker.name)
  return (
    <div className="flex items-stretch">
      <button
        type="button"
        disabled={target === undefined}
        onClick={() => target !== undefined && onJump(target)}
        className={cn('relative min-w-0 flex-1', JUMP_ROW, 'items-center py-1.5 disabled:cursor-default disabled:opacity-60')}
      >
        {body}
      </button>
      <button
        type="button"
        aria-pressed={on}
        aria-label={t`Citește doar intervențiile: ${speaker.name}`}
        onClick={() => model.toggleSpeaker(speaker.name)}
        className={cn('ml-1 inline-flex w-9 shrink-0 items-center justify-center rounded-sm transition-colors hover:bg-muted', on ? 'bg-foreground text-background hover:bg-foreground/90' : 'text-muted-foreground')}
      >
        <ListFilter aria-hidden="true" className="size-4" />
      </button>
    </div>
  )
}

const SHOWN_FIRST = 8
const SHOWN_ON_PHONE = 5

export function WhoSpokePanel({ model, mode, onJump, idPrefix }: { readonly model: SittingModel; readonly mode: 'filter' | 'jump'; readonly onJump: Jump; readonly idPrefix: string }) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const chairs = model.speakers.filter((speaker) => speaker.chair).sort((a, b) => a.firstPosition - b.firstPosition)
  const others = model.speakers.filter((speaker) => !speaker.chair).sort(byTurns)
  const max = Math.max(1, ...model.speakers.map((speaker) => speaker.count))
  const folded = foldRomanian(query.trim())
  const matching = folded ? others.filter((speaker) => foldRomanian(speaker.name).includes(folded)) : others
  const shown = open || folded ? matching : matching.slice(0, SHOWN_FIRST)
  const anyGroup = model.speakers.some((speaker) => speaker.group)
  const titleId = `${idPrefix}-title`

  if (model.speakers.length === 0) return null
  return (
    <section aria-labelledby={titleId}>
      <h2 id={titleId} className={mode === 'filter' ? 'text-base font-semibold text-foreground' : HUB_CAPTION_CLASS}>
        {t`Cine a vorbit`}
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        {plural(model.speakers.length, { one: '# vorbitor', few: '# vorbitori', other: '# de vorbitori' })}, {turnsLabel(model.totalContributions)}.{' '}
        {mode === 'filter' ? t`Bifează un nume ca să citești doar intervențiile lui.` : t`Un nume duce la prima lui intervenție.`}
      </p>

      {model.filterActive ? (
        <button type="button" onClick={model.clearSpeakers} className="mt-3 inline-flex min-h-9 items-center rounded-sm border px-3 text-sm font-medium text-foreground transition-colors hover:bg-muted">
          <Trans>Arată toată ședința</Trans>
        </button>
      ) : null}

      {chairs.length > 0 ? (
        <>
          <h3 className="mt-4 text-xs font-medium text-muted-foreground">{t`Au condus ședința`}</h3>
          <ul className="mt-1">
            {chairs.map((speaker) => (
              <li key={speaker.name}>
                <SpeakerRow model={model} speaker={speaker} max={max} mode={mode} onJump={onJump} />
              </li>
            ))}
          </ul>
        </>
      ) : null}

      <h3 className="mt-4 text-xs font-medium text-muted-foreground">{chairs.length > 0 ? t`Au luat cuvântul` : t`Vorbitori`}</h3>
      {others.length > 15 && open ? (
        <Input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t`Caută un nume`}
          aria-label={t`Caută un vorbitor`}
          className="mt-2 h-9 text-base sm:text-sm"
        />
      ) : null}
      <ul className="mt-1">
        {shown.map((speaker, index) => (
          // Collapsed, a phone shows five; the rest of the first eight from `sm`.
          <li key={speaker.name} className={cn(!open && !folded && index >= SHOWN_ON_PHONE && 'max-sm:hidden')}>
            <SpeakerRow model={model} speaker={speaker} max={max} mode={mode} onJump={onJump} />
          </li>
        ))}
      </ul>
      {folded && matching.length === 0 ? <p className={QUIET_NOTE}>{t`Niciun vorbitor cu acest nume.`}</p> : null}
      {others.length > SHOWN_ON_PHONE ? (
        <button
          type="button"
          onClick={() => setOpen(!open)}
          className={cn('mt-1 inline-flex min-h-9 items-center text-sm font-medium text-foreground underline-offset-4 hover:underline', !open && others.length <= SHOWN_FIRST && 'sm:hidden')}
        >
          {open ? t`Mai puțini` : plural(model.speakers.length, { one: 'Vorbitorul', few: 'Toți cei # vorbitori', other: 'Toți cei # de vorbitori' })}
        </button>
      ) : null}

      <p className={QUIET_NOTE}>
        {chairs.length > 0 ? t`„Au condus": numiți în nota stenogramei despre conducerea ședinței.` : null}{' '}
        {anyGroup
          ? t`Grupul este cel de azi al mandatului, nu neapărat cel din ziua ședinței.`
          : t`Fără grupuri: citim doar membrii legislaturii curente.`}{' '}
        {t`Bara: luările de cuvânt, față de cel mai activ vorbitor.`}
      </p>
    </section>
  )
}

/** The chairs' names in the order they first spoke, for the head's line. */
export function chairNames(model: SittingModel, locale: string): string | undefined {
  const names = model.speakers
    .filter((speaker) => speaker.chair)
    .sort((a, b) => a.firstPosition - b.firstPosition)
    .map((speaker) => speaker.name)
  return names.length > 0 ? listOf(names, locale) : undefined
}
