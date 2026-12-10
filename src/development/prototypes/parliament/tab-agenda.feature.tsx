import { Link } from '@tanstack/react-router'
import { useParliamentAgenda } from '@/features/parliament/hooks/use-parliament-data'
import { agendaTranscriptCount, countAgendaItemFilters, formatAgendaDay, isJointSittingTitle } from '@/features/parliament/lib/agenda-format'
import { countedNoun } from '@/features/parliament/lib/list-surface-theme'
import { SHOW_MORE_CLASS } from '@/features/procurement/components/home/home-chrome'
import { HUB_CAPTION_CLASS } from '@/features/statistics/components/hub/hub-chrome'
import { cn } from '@/lib/utils'
import type { ParliamentAgenda, ParliamentAgendaItem } from '@/schemas/parliament'
import { AgendaLoadError, EMPTY_CLASS, JointMark, LEDGER_LIST_CLASS, agendaDaysLabel } from './tab-agenda.parts'

/**
 * The newest agenda, opened: its days and figures, then its first points, each bill a link to the bill's page.
 * It answers what today's feature card only points at: what the plenary has on its table. The points are one more
 * read (`parliamentAgenda`, the agenda's page's own): the head stands on the list's read and shows without it.
 */

/** Points shown: six from `sm`, four on a phone. */
const POINTS_SHOWN = 6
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
 * One point. A bill with a page here makes the whole row a link to it; a bill the source names and we hold no page
 * for is printed without a link (today's rule). The source's welded description is never printed.
 */
function PointRow({ item, className }: { readonly item: ParliamentAgendaItem; readonly className?: string }) {
  const body = (
    <>
      <span className="text-sm tabular-nums text-muted-foreground">{item.numberText ?? ''}</span>
      <span className="min-w-0">
        {item.billLabel !== undefined || item.lawCategory !== undefined ? (
          <span className="block text-xs text-muted-foreground">
            {item.billLabel !== undefined ? <span className="font-semibold text-foreground">{item.billLabel}</span> : null}
            {item.billLabel !== undefined && item.lawCategory !== undefined ? ' · ' : null}
            {item.lawCategory}
          </span>
        ) : null}
        {item.titleText !== undefined ? <span className="mt-0.5 line-clamp-2 text-sm leading-snug text-foreground group-hover:underline group-hover:underline-offset-4">{item.titleText}</span> : null}
        {item.procedureUrgency || item.debateReservation ? (
          <span className="mt-1 flex flex-wrap gap-x-4 gap-y-0.5 text-xs text-muted-foreground">
            {item.debateReservation ? <PointFlag shape="diamond">Se dezbate doar dacă raportul e depus</PointFlag> : null}
            {item.procedureUrgency ? <PointFlag shape="disc">Procedură de urgență</PointFlag> : null}
          </span>
        ) : null}
      </span>
    </>
  )
  const rowClass = 'grid h-full grid-cols-[1.75rem_minmax(0,1fr)] gap-x-2 px-1 py-2.5'
  return (
    <li className={cn('border-b border-border/70', className)}>
      {item.billKey !== undefined ? (
        <Link to="/parlament/proiecte/$billId" params={{ billId: item.billKey }} className={cn(rowClass, 'group transition-colors hover:bg-muted/40')}>
          {body}
        </Link>
      ) : (
        <div className={rowClass}>{body}</div>
      )}
    </li>
  )
}

const POINTS_CAPTION_CLASS = cn(HUB_CAPTION_CLASS, 'mb-2')

function Points({ agenda }: { readonly agenda: ParliamentAgenda }) {
  const { data, isLoading, isError, refetch } = useParliamentAgenda(agenda.agendaKey)
  if (isLoading) {
    return (
      <>
        <p className={POINTS_CAPTION_CLASS}>Primele puncte</p>
        <div className={LEDGER_LIST_CLASS} aria-busy="true" aria-label="Se încarcă punctele">
          {Array.from({ length: POINTS_SHOWN_PHONE }, (_, index) => (
            <div key={index} className="flex h-16 items-center px-1">
              <span className="h-3 w-full animate-pulse rounded-sm bg-muted" />
            </div>
          ))}
        </div>
      </>
    )
  }
  if (isError) return <AgendaLoadError what="Punctele ordinii de zi" onRetry={() => void refetch()} />
  const items = data?.items ?? []
  if (items.length === 0) return <p className={EMPTY_CLASS}>Sursa nu a publicat puncte pentru această ordine de zi.</p>
  // The points up for debate lead; the opening notices (documents handed out, requests) stay on the agenda's page.
  const debate = items.filter((item) => item.itemKind === 'debate')
  const shown = (debate.length > 0 ? debate : items).slice(0, POINTS_SHOWN)
  const flags = countAgendaItemFilters(items)
  return (
    <>
      <p className={POINTS_CAPTION_CLASS}>{debate.length > 0 ? 'Primele puncte în dezbatere' : 'Primele puncte'}</p>
      {/* Two columns from `lg`, read across: the source's own numbers say the order. */}
      <ol className="grid grid-cols-1 border-t border-border/70 lg:grid-cols-2 lg:gap-x-8">
        {shown.map((item, index) => (
          <PointRow key={item.agendaItemKey} item={item} className={index >= POINTS_SHOWN_PHONE ? 'hidden sm:block' : undefined} />
        ))}
      </ol>
      {flags.urgenta > 0 || flags.rezerva > 0 ? (
        <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
          <span>În toată ordinea de zi:</span>
          {flags.rezerva > 0 ? <PointFlag shape="diamond">{`doar dacă raportul e depus: ${String(flags.rezerva)}`}</PointFlag> : null}
          {flags.urgenta > 0 ? <PointFlag shape="disc">{`procedură de urgență: ${String(flags.urgenta)}`}</PointFlag> : null}
        </p>
      ) : null}
    </>
  )
}

export function NewestAgenda({ agenda }: { readonly agenda: ParliamentAgenda }) {
  const joint = isJointSittingTitle(agenda.title)
  const transcripts = agendaTranscriptCount(agenda)
  const facts = [
    `${String(agenda.itemCount)} ${countedNoun(agenda.itemCount, 'punct', 'puncte')}`,
    agenda.namedBillCount > 0 ? `${String(agenda.namedBillCount)} ${countedNoun(agenda.namedBillCount, 'proiect', 'proiecte')}` : null,
    transcripts > 0 ? `${String(transcripts)} ${countedNoun(transcripts, 'stenogramă', 'stenograme')}` : null,
  ].filter((fact): fact is string => fact !== null)
  const titleId = 'tab-agenda-newest'
  return (
    <section aria-labelledby={titleId} data-agenda-newest>
      <div className="flex flex-col gap-x-8 gap-y-1 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          {/* Today's words. Not "the current sitting": the days are the planned ones and may be past. */}
          <p className={HUB_CAPTION_CLASS}>Ședință în prim-plan</p>
          <h2 id={titleId} className="mt-2 text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
            {agendaDaysLabel(agenda)}
          </h2>
          {joint ? <JointMark className="mt-2 flex" /> : null}
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            {facts.join(' · ')} · {agenda.approvedDate === undefined ? 'fără dată de aprobare publicată' : `aprobată la ${formatAgendaDay(agenda.approvedDate)}`}
          </p>
        </div>
        <Link to="/parlament/agenda/$agendaKey" params={{ agendaKey: agenda.agendaKey }} className={cn(SHOW_MORE_CLASS, 'mt-0 shrink-0')}>
          {agenda.itemCount > 1 ? `Toate cele ${String(agenda.itemCount)} ${countedNoun(agenda.itemCount, 'punct', 'puncte')}` : 'Deschide ordinea de zi'}
          <span aria-hidden="true">&nbsp;→</span>
        </Link>
      </div>
      <div className="mt-5">
        <Points agenda={agenda} />
      </div>
    </section>
  )
}
