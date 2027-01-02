import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { plural, t } from '@lingui/core/macro'
import { ArrowRight } from 'lucide-react'
import { HUB_CAPTION_CLASS, HubLoadError, HubPending } from '@/features/statistics/components/hub/hub-chrome'
import { cn } from '@/lib/utils'
import type { StenogramSittingModel } from '../hooks/use-stenogram-sitting'
import { useParliamentLocale } from '../hooks/use-parliament-locale'
import { toVoteDetailChamberParam } from '../lib/formatting'
import { withParliamentSiteKeys } from '../lib/parliament-list-address'
import { PARLIAMENT_ROW_CLASS, PARLIAMENT_ROWS_CLASS } from '../lib/parliament-main-theme'
import { listOf, shortDay } from '../lib/stenogram-sitting-model'
import { VoteThumbs } from './votes-register-rows'

/**
 * The head's day card (owner, 10 Dec 2026, variant A): what was on the agenda and what was voted that day. Each says
 * what its join is. A printed heading is the transcript's own; the Chamber's plan and the same day's votes are „the
 * same day, the same chamber", never „debated here" (`bill-vote-stenogram-context.ts`).
 */

const QUIET_NOTE = 'mt-2 text-xs leading-relaxed text-muted-foreground'
const MORE_LINK = 'mt-2 inline-flex min-h-9 items-center gap-1 text-sm font-medium text-foreground underline-offset-4 hover:underline'
const SHOWN = 3

/** The headings the transcript printed, as jumps. Under a filter, only the sections that still hold a chosen speaker. */
function PrintedPoints({ model }: { readonly model: StenogramSittingModel }) {
  const [open, setOpen] = useState(false)
  const entries = model.toc
  const shown = open ? entries : entries.slice(0, SHOWN)
  if (entries.length === 0) return <p className={QUIET_NOTE}>{t`Niciun punct al stenogramei nu conține vorbitorii selectați.`}</p>
  return (
    <>
      <ol className={cn('mt-2', PARLIAMENT_ROWS_CLASS)}>
        {shown.map((entry, index) => (
          <li key={entry.segmentKey}>
            <button
              type="button"
              className="group grid w-full grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-3 px-1 py-2 text-left transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              onClick={() => model.jumpTo(entry.position)}
            >
              <span className="line-clamp-2 min-w-0 text-sm text-foreground">
                <span className="mr-1.5 text-xs tabular-nums text-muted-foreground">{index + 1}.</span>
                <span className="group-hover:underline group-hover:underline-offset-4">{entry.label}</span>
              </span>
              <span className="whitespace-nowrap text-xs tabular-nums text-muted-foreground">{entry.speechCount}</span>
            </button>
          </li>
        ))}
      </ol>
      {entries.length > SHOWN ? (
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="mt-2 inline-flex min-h-9 items-center text-sm font-medium text-foreground underline-offset-4 hover:underline">
          {open ? t`Mai puține` : plural(entries.length, { one: 'Punctul', few: 'Toate cele # puncte', other: 'Toate cele # de puncte' })}
        </button>
      ) : null}
      <p className={QUIET_NOTE}>{t`Titlurile tipărite în stenogramă; cifra din dreapta: luările de cuvânt de sub fiecare.`}</p>
    </>
  )
}

/** The Chamber's published agenda for the day: a plan, with the days it covers, never „what was debated". */
function PlannedPoints({ model }: { readonly model: StenogramSittingModel }) {
  const locale = useParliamentLocale()
  const plan = model.day.plannedAgenda
  if (!plan) return null
  const days = listOf(plan.days.map((day) => shortDay(day, locale)))
  const points = model.day.agendaPoints?.points.slice(0, SHOWN) ?? []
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
                <span className="line-clamp-1 text-muted-foreground">{point.titleText ?? ''}</span>
              </span>
            </li>
          ))}
        </ol>
      ) : model.day.agendaPointsError ? (
        <div className="mt-2">
          <HubLoadError onRetry={model.day.retryAgenda} />
        </div>
      ) : model.day.agendaPoints === undefined ? (
        <HubPending rows={SHOWN} className="mt-2" />
      ) : null}
      <Link to="/parlament/agenda/$agendaKey" params={{ agendaKey: plan.agendaKey }} search={withParliamentSiteKeys({}) as never} className={MORE_LINK}>
        {plural(plan.itemCount, { one: 'Ordinea de zi · # punct', few: 'Ordinea de zi · # puncte', other: 'Ordinea de zi · # de puncte' })}
        <ArrowRight aria-hidden="true" className="size-3.5" />
      </Link>
    </>
  )
}

function AgendaBlock({ model }: { readonly model: StenogramSittingModel }) {
  const printed = model.hasPrintedPoints
  return (
    <div>
      <h2 className={HUB_CAPTION_CLASS}>{printed ? t`Punctele din stenogramă` : t`Pe ordinea de zi`}</h2>
      {printed ? (
        <PrintedPoints model={model} />
      ) : model.day.plannedAgenda ? (
        <PlannedPoints model={model} />
      ) : model.day.agendaError ? (
        // A failed read is not „no agenda published": it says so, with a retry.
        <div className="mt-2">
          <HubLoadError onRetry={model.day.retryAgenda} />
        </div>
      ) : model.day.agendaPending ? (
        <HubPending rows={SHOWN} className="mt-2" />
      ) : (
        <p className={QUIET_NOTE}>
          {model.session?.chamber === 'senat'
            ? t`Stenograma nu tipărește titluri de puncte. Ordinea de zi a Senatului nu este preluată.`
            : !model.session?.sessionDate
              ? t`Fără data ședinței, nu putem identifica ordinea de zi.`
              : t`Stenograma nu tipărește titluri de puncte și nu avem o ordine de zi publicată pentru această zi.`}
        </p>
      )}
    </div>
  )
}

function VotesBlock({ model }: { readonly model: StenogramSittingModel }) {
  const read = model.day.votes
  const date = model.session?.sessionDate
  const chamber = model.day.voteChamber
  if (!read.enabled || !chamber || !date) return null
  const shown = read.list.slice(0, SHOWN)
  // The register holds more than the card shows: a page it did not read whole, or a counted day past the first rows.
  const more = shown.length > 0 && (!read.complete || (read.figure ?? 0) > shown.length)
  return (
    <div>
      <h2 className={cn(HUB_CAPTION_CLASS, 'flex flex-wrap items-baseline gap-x-2')}>
        {t`Voturi în plen în aceeași zi`}
        {read.figure !== undefined ? <span className="text-xs font-normal tabular-nums text-muted-foreground">{read.figure}</span> : null}
      </h2>
      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{t`Aceeași zi și aceeași cameră; sursa nu leagă voturile de stenogramă.`}</p>
      {read.isError ? (
        <div className="mt-2">
          <HubLoadError onRetry={read.retry} />
        </div>
      ) : read.isPending ? (
        <HubPending rows={2} className="mt-2" />
      ) : shown.length === 0 ? (
        // The register does not cover every year: an empty day is not a day without votes.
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
      {!read.isPending && !read.isError && more ? (
        <Link to="/parlament/voturi" search={withParliamentSiteKeys({ chamber, from: date, to: date }) as never} className={MORE_LINK}>
          {/* The count only when the register counted it; an estimate is not printed as a number. The Senate's days are not said to be whole. */}
          {chamber === 'senat'
            ? t`Voturile zilei`
            : read.figure === undefined
              ? t`Toate voturile zilei`
              : plural(read.figure, { one: 'Votul zilei', few: 'Toate cele # voturi ale zilei', other: 'Toate cele # de voturi ale zilei' })}
          <ArrowRight aria-hidden="true" className="size-3.5" />
        </Link>
      ) : null}
    </div>
  )
}

export function StenogramSittingDayCard({ model }: { readonly model: StenogramSittingModel }) {
  return (
    <div className="space-y-5 border bg-background p-5 shadow-sm print:hidden" data-sitting-day>
      <AgendaBlock model={model} />
      <VotesBlock model={model} />
    </div>
  )
}
