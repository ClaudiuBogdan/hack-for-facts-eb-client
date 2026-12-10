import { plural, t } from '@lingui/core/macro'
import { Link } from '@tanstack/react-router'
import { SHOW_MORE_CLASS } from '@/features/procurement/components/home/home-chrome'
import { HUB_CAPTION_CLASS } from '@/features/statistics/components/hub/hub-chrome'
import { cn } from '@/lib/utils'
import type { ParliamentAgenda } from '@/schemas/parliament'
import type { AgendaPoint } from '../api/parliament-agenda-points-api'
import { useAgendaPoints } from '../hooks/use-agenda-list'
import { useParliamentLocale } from '../hooks/use-parliament-locale'
import { agendaSpan, agendaTranscriptCount, formatAgendaDay, formatAgendaDays, isJointSittingTitle } from '../lib/agenda-format'
import { billsText, pointsText, sittingDaysText, transcriptsText, undatedSittingsText } from '../lib/agenda-list-words'
import { parliamentSiteKeys } from '../lib/parliament-list-address'
import { AgendaLoadError, EMPTY_CLASS, JointMark, LEDGER_LIST_CLASS } from './agenda-list-ledger'

/**
 * The newest agenda, opened (design B, owner 9 Dec 2026): its days and figures, then its first debate points, each
 * bill a link to the bill's page. It answers what the plenary has on its table. The points are the light read
 * (`ParliamentAgendaPoints`); the head stands on the list's read and shows without it.
 *
 * Left out on purpose (all stay on the agenda's page): "Cameră decizională" (true of most points, so it marks
 * nothing), the Senate line, the rapporteurs and the documents.
 */

/** Points shown on a phone; from `sm`, all the read holds (six). */
const POINTS_SHOWN_PHONE = 4

/** A flag the source prints against a point: a shape and its name. */
function PointFlag({ shape, children }: { readonly shape: 'disc' | 'diamond'; readonly children: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span aria-hidden="true" className={cn('size-2 shrink-0', shape === 'disc' ? 'rounded-full bg-primary' : 'rotate-45 bg-status-partial-fg')} />
      {children}
    </span>
  )
}

/**
 * One point. A bill with a page here makes the whole row a link to it; a bill the source names and we hold no page for
 * is printed without a link. The title is printed as served (it ends with a repeat of the bill's label and category).
 */
function PointRow({ point, className }: { readonly point: AgendaPoint; readonly className?: string }) {
  const body = (
    <>
      <span className="text-sm tabular-nums text-muted-foreground">{point.numberText ?? ''}</span>
      <span className="min-w-0">
        {point.billLabel !== undefined || point.lawCategory !== undefined ? (
          <span className="block text-xs text-muted-foreground">
            {point.billLabel !== undefined ? <span className="font-semibold text-foreground">{point.billLabel}</span> : null}
            {point.billLabel !== undefined && point.lawCategory !== undefined ? ' · ' : null}
            {point.lawCategory}
          </span>
        ) : null}
        {point.titleText !== undefined ? (
          <span className="mt-0.5 line-clamp-2 text-sm leading-snug text-foreground group-hover:underline group-hover:underline-offset-4">{point.titleText}</span>
        ) : null}
        {point.procedureUrgency || point.debateReservation ? (
          <span className="mt-1 flex flex-wrap gap-x-4 gap-y-0.5 text-xs text-muted-foreground">
            {point.debateReservation ? <PointFlag shape="diamond">{t`Se dezbate doar dacă raportul e depus`}</PointFlag> : null}
            {point.procedureUrgency ? <PointFlag shape="disc">{t`Procedură de urgență`}</PointFlag> : null}
          </span>
        ) : null}
      </span>
    </>
  )
  const rowClass = 'grid h-full grid-cols-[1.75rem_minmax(0,1fr)] gap-x-2 px-1 py-2.5'
  return (
    <li className={cn('border-b border-border/70', className)} data-agenda-point>
      {point.billKey !== undefined ? (
        <Link to="/parlament/proiecte/$billId" params={{ billId: point.billKey }} search={parliamentSiteKeys as never} className={cn(rowClass, 'group transition-colors hover:bg-muted/40')}>
          {body}
        </Link>
      ) : (
        <div className={rowClass}>{body}</div>
      )}
    </li>
  )
}

const POINTS_CAPTION_CLASS = cn(HUB_CAPTION_CLASS, 'mb-2')

/** "6 din 83": the points shown of the agenda's debate points. */
const shownOf = (shown: number, total: number) => t`${shown} din ${total}`

function Points({ agenda }: { readonly agenda: ParliamentAgenda }) {
  const { data, isError, refetch } = useAgendaPoints(agenda.agendaKey)
  if (isError) return <AgendaLoadError message={t`Punctele ordinii de zi nu s-au încărcat. O eroare de citire nu înseamnă că nu există.`} onRetry={() => void refetch()} />
  // Not read yet (loading, or the server's render): never "none".
  if (data === undefined) {
    return (
      <>
        <p className={POINTS_CAPTION_CLASS}>{t`Primele puncte în dezbatere`}</p>
        <div className={LEDGER_LIST_CLASS} aria-busy="true" aria-label={t`Se încarcă punctele`}>
          {Array.from({ length: POINTS_SHOWN_PHONE }, (_, index) => (
            <div key={index} className="flex h-16 items-center px-1">
              <span className="h-3 w-full animate-pulse rounded-sm bg-muted" />
            </div>
          ))}
        </div>
      </>
    )
  }
  // `null`: the agenda is no longer served under its key (the list's read is older than the points'). That says
  // nothing of its points: the head's link to the agenda's page is enough.
  if (data === null) return null
  if (data.itemCount === 0) return <p className={EMPTY_CLASS}>{t`Sursa nu a publicat puncte pentru această ordine de zi.`}</p>
  // The read asks for debate points only: none means the agenda holds only notices (documents handed out, requests).
  if (data.points.length === 0) return <p className={EMPTY_CLASS}>{t`Niciun punct în dezbatere în această ordine de zi. Celelalte puncte sunt pe pagina ei.`}</p>
  const shownPhone = Math.min(data.points.length, POINTS_SHOWN_PHONE)
  return (
    <>
      <p className={POINTS_CAPTION_CLASS}>
        {t`Primele puncte în dezbatere`}
        <span className="font-normal text-muted-foreground">
          {' · '}
          <span className="sm:hidden">{shownOf(shownPhone, data.debateCount)}</span>
          <span className="hidden sm:inline">{shownOf(data.points.length, data.debateCount)}</span>
        </span>
      </p>
      {/* Two columns from `lg`, read across: the source's own numbers say the order. */}
      <ol className="grid grid-cols-1 border-t border-border/70 lg:grid-cols-2 lg:gap-x-8">
        {data.points.map((point, index) => (
          <PointRow key={point.agendaItemKey} point={point} className={index >= POINTS_SHOWN_PHONE ? 'hidden sm:block' : undefined} />
        ))}
      </ol>
      {data.urgentCount > 0 || data.reservedCount > 0 ? (
        <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
          <span>{t`În toată ordinea de zi:`}</span>
          {data.reservedCount > 0 ? <PointFlag shape="diamond">{t`doar dacă raportul e depus: ${data.reservedCount}`}</PointFlag> : null}
          {data.urgentCount > 0 ? <PointFlag shape="disc">{t`procedură de urgență: ${data.urgentCount}`}</PointFlag> : null}
        </p>
      ) : null}
    </>
  )
}

/**
 * `headingLevel` and `idPrefix` are for a page that sets the block under its own `h2` (the main page's band); the
 * agenda list keeps the defaults.
 */
export function AgendaNewest({
  agenda,
  headingLevel = 2,
  idPrefix = 'parlament-agenda',
}: {
  readonly agenda: ParliamentAgenda
  readonly headingLevel?: 2 | 3
  readonly idPrefix?: string
}) {
  const locale = useParliamentLocale()
  const span = agendaSpan(agenda.sittings)
  const transcripts = agendaTranscriptCount(agenda)
  // Today's card says the days' count and the undated sittings: so does the opened agenda.
  const facts = [
    pointsText(agenda.itemCount),
    agenda.namedBillCount > 0 ? billsText(agenda.namedBillCount) : null,
    span.datedDays > 1 ? sittingDaysText(span.datedDays) : null,
    transcripts > 0 ? transcriptsText(transcripts) : null,
    span.undatedDays > 0 ? undatedSittingsText(span.undatedDays) : null,
  ].filter((fact): fact is string => fact !== null)
  const titleId = `${idPrefix}-newest`
  const Title = headingLevel === 3 ? 'h3' : 'h2'
  return (
    <section aria-labelledby={titleId} data-agenda-newest>
      <div className="flex flex-col gap-x-8 gap-y-1 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          {/* Today's words. Not "the current sitting": the days are the planned ones and may be past. */}
          <p className={HUB_CAPTION_CLASS}>{t`Ședință în prim-plan`}</p>
          <Title id={titleId} className="mt-2 text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
            {formatAgendaDays(agenda.sittings, locale) ?? t`Ședință fără dată publicată`}
          </Title>
          {isJointSittingTitle(agenda.title) ? <JointMark className="mt-2 flex" /> : null}
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{facts.join(' · ')}</p>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {agenda.approvedDate === undefined ? t`Fără dată de aprobare publicată` : t`Aprobată la ${formatAgendaDay(agenda.approvedDate, locale)}`}
          </p>
        </div>
        <Link to="/parlament/agenda/$agendaKey" params={{ agendaKey: agenda.agendaKey }} search={parliamentSiteKeys as never} className={cn(SHOW_MORE_CLASS, 'mt-0 shrink-0')}>
          {agenda.itemCount > 1 ? allPointsText(agenda.itemCount) : t`Deschide ordinea de zi`}
          <span aria-hidden="true">&nbsp;→</span>
        </Link>
      </div>
      <div className="mt-5">
        <Points agenda={agenda} />
      </div>
    </section>
  )
}

/** "Toate cele 86 de puncte": the link to the agenda's page, said for more than one point. */
function allPointsText(count: number): string {
  return plural(count, { one: 'Toate cele # puncte', few: 'Toate cele # puncte', other: 'Toate cele # de puncte' })
}
