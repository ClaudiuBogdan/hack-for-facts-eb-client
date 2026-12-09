import type { ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { HUB_BILLS_SEARCH } from '@/features/parliament/hooks/parliament-hub-queries'
import { useParliamentAgendas, useParliamentBills, useParliamentHub } from '@/features/parliament/hooks/use-parliament-data'
import { agendaBodyLabel, agendaSpan, formatAgendaDay, formatAgendaDayRange, isJointSittingTitle } from '@/features/parliament/lib/agenda-format'
import { formatSeatSharePercent, formatVoteDayLong, getChamberLabel } from '@/features/parliament/lib/formatting'
import { PARLIAMENT_GROUP_FALLBACK_COLOR } from '@/features/parliament/lib/group-colors'
import { countedNoun } from '@/features/parliament/lib/list-surface-theme'
import { HomeBand, SHOW_MORE_CLASS } from '@/features/procurement/components/home/home-chrome'
import { HUB_CAPTION_CLASS, HubLoadError, HubPending, HubSectionHead } from '@/features/statistics/components/hub/hub-chrome'
import { cn } from '@/lib/utils'
import type { ParliamentGroup } from '@/schemas/parliament'
import { LIST_CLASS, ROW_CLASS } from './main-page.head'
import { ProtoLink, type SectionId } from './navigation.state'

/**
 * The main page's bands, in the bar's order: bills, members by group, the order of the day. Each is one read
 * today's main page already makes, drawn with the hubs' rows. Every body tells three states apart: loading,
 * served but empty, and failed (with a retry): a failed read never prints "there are none".
 *
 * Rows that open a bill, a group or an agenda lead to today's real pages: those pages keep their design.
 */

// The hubs' band grid (`justice-hub-bands.tsx`): the head on five columns, the body on seven.
const BAND_GRID = 'grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-8'
const EMPTY_CLASS = 'border-y py-4 text-sm text-muted-foreground'
const TITLE_CLASS = 'line-clamp-2 text-sm font-medium leading-snug text-foreground group-hover:underline group-hover:underline-offset-4'
const META_CLASS = 'mt-1 block truncate text-xs text-muted-foreground'

export function Band({ id, title, lede, more, children }: { readonly id: SectionId; readonly title: string; readonly lede: ReactNode; readonly more: string; readonly children: ReactNode }) {
  const titleId = `proto-main-${id}-title`
  return (
    <HomeBand id={id} labelledBy={titleId}>
      <div className={BAND_GRID}>
        <div className="min-w-0 lg:col-span-5">
          <HubSectionHead titleId={titleId} title={title} lede={lede} />
        </div>
        <div className="min-w-0 lg:col-span-7" data-reveal>
          {children}
          <ProtoLink to={{ screen: 'sectiune', section: id }} className={SHOW_MORE_CLASS}>
            {more}
            <span aria-hidden="true">&nbsp;→</span>
          </ProtoLink>
        </div>
      </div>
    </HomeBand>
  )
}

/**
 * A bill with no published date is given 1 January of its year by the data layer, and a real 1 January reads the
 * same. Until the data layer keeps the two apart, such a date is not printed.
 */
function billDate(lastUpdatedAt: string): string | null {
  return /^\d{4}-01-01T00:00:00\+03:00$/.test(lastUpdatedAt) ? null : formatVoteDayLong(lastUpdatedAt)
}

/** The four bills that moved last: `parliamentBills`, first page of four. */
export function BillsBand() {
  const { data, isLoading, isError, refetch } = useParliamentBills(HUB_BILLS_SEARCH)
  return (
    <Band id="proiecte" title="Proiecte de lege" lede="Proiectele și propunerile legislative care s-au mișcat cel mai recent, cu etapa la care au ajuns." more="Toate proiectele de lege">
      {data ? (
        data.bills.length === 0 ? (
          <p className={EMPTY_CLASS}>Niciun proiect de lege în lista servită.</p>
        ) : (
          <ol className={LIST_CLASS}>
            {data.bills.map((bill) => {
              const date = billDate(bill.lastUpdatedAt)
              return (
                <li key={bill.billId}>
                  <Link to="/parlament/proiecte/$billId" params={{ billId: bill.billId }} className={cn(ROW_CLASS, 'grid-cols-1 py-3 sm:grid-cols-[minmax(0,1fr)_auto]')}>
                    <span className="min-w-0">
                      <span className={TITLE_CLASS}>{bill.title}</span>
                      <span className={META_CLASS}>
                        {bill.number} · {bill.currentStageLabel}
                        {/* On a phone the date joins this line, so the title keeps the row's width. */}
                        {date ? <span className="sm:hidden"> · {date}</span> : null}
                      </span>
                    </span>
                    {date ? <span className="hidden whitespace-nowrap text-right text-xs tabular-nums text-muted-foreground sm:block">{date}</span> : null}
                  </Link>
                </li>
              )
            })}
          </ol>
        )
      ) : isError ? (
        <HubLoadError onRetry={() => void refetch()} />
      ) : isLoading ? (
        <HubPending rows={4} />
      ) : null}
    </Band>
  )
}

// The unaffiliated members come as an entry of the groups list; its id starts with this (the colour table keys it so).
const UNAFFILIATED_ID = /^neafiliat/

function ChamberGroups({ chamber, groups, seats }: { readonly chamber: 'camera' | 'senat'; readonly groups: readonly ParliamentGroup[]; readonly seats: number }) {
  // Largest first, the unaffiliated members last: they are not a group.
  const rows = [...groups].sort((left, right) => Number(UNAFFILIATED_ID.test(left.groupId)) - Number(UNAFFILIATED_ID.test(right.groupId)) || right.memberCount - left.memberCount)
  const headingId = `proto-main-groups-${chamber}`
  return (
    <div className="min-w-0">
      <h3 id={headingId} className={HUB_CAPTION_CLASS}>
        {getChamberLabel(chamber)}
        <span className="ml-2 font-normal tabular-nums text-muted-foreground">
          {seats} {countedNoun(seats, 'loc ocupat', 'locuri ocupate')}
        </span>
      </h3>
      {/* The proportion at a glance; the rows under it say the same in words and figures. */}
      <div className="mt-3 flex h-2.5 gap-px" aria-hidden="true">
        {rows.map((group) => (
          <span key={group.groupId} style={{ width: `${(group.memberCount / seats) * 100}%`, backgroundColor: group.color ?? PARLIAMENT_GROUP_FALLBACK_COLOR }} />
        ))}
      </div>
      <ul aria-labelledby={headingId} className={cn('mt-3', LIST_CLASS)}>
        {rows.map((group) => (
          <li key={group.groupId}>
            <Link to="/parlament/grupuri/$groupId" params={{ groupId: group.groupId }} className={cn(ROW_CLASS, 'items-center py-2')}>
              <span className="flex min-w-0 items-center gap-2.5">
                <span aria-hidden="true" className="size-2.5 shrink-0 rounded-[2px]" style={{ backgroundColor: group.color ?? PARLIAMENT_GROUP_FALLBACK_COLOR }} />
                <span className="truncate text-sm text-foreground group-hover:underline group-hover:underline-offset-4">{group.name}</span>
              </span>
              <span className="whitespace-nowrap text-right text-sm tabular-nums">
                <span className="font-semibold text-foreground">{group.memberCount}</span>
                <span className="ml-2 inline-block w-10 text-xs text-muted-foreground">{formatSeatSharePercent(group.memberCount, seats)}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** Seats per group in each chamber: the hub's groups read, the current seats. No roster is read. */
export function MembersBand() {
  const { data, isLoading, isError, refetch } = useParliamentHub()
  const hasUnaffiliated = data?.groups.some((group) => UNAFFILIATED_ID.test(group.groupId)) ?? false
  return (
    <Band id="grupuri" title="Parlamentari" lede="Câte locuri ocupă fiecare grup parlamentar în Camera Deputaților și în Senat." more="Toți parlamentarii">
      {data ? (
        data.groups.length === 0 ? (
          <p className={EMPTY_CLASS}>Niciun grup parlamentar în lista servită.</p>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-8 sm:grid-cols-2">
              {(['camera', 'senat'] as const).map((chamber) => (
                <ChamberGroups key={chamber} chamber={chamber} groups={data.groups.filter((group) => group.chamber === chamber)} seats={data.memberCountByChamber[chamber]} />
              ))}
            </div>
            {hasUnaffiliated ? <p className="mt-3 text-xs leading-relaxed text-muted-foreground">Parlamentarii neafiliați nu formează un grup; sunt numărați separat.</p> : null}
          </>
        )
      ) : isError ? (
        <HubLoadError onRetry={() => void refetch()} />
      ) : isLoading ? (
        <HubPending rows={8} />
      ) : null}
    </Band>
  )
}

/** The three latest orders of the day: `ParliamentAgendas`, first page (twenty rows), three shown. */
export function AgendaBand() {
  const { data, isLoading, isError, refetch } = useParliamentAgendas(1)
  return (
    <Band
      id="agenda"
      title="Ordinea de zi"
      lede="Ce și-a propus plenul Camerei Deputaților să ia în discuție. O ordine de zi este un plan, nu o consemnare a ce s-a votat."
      more="Toate ordinile de zi"
    >
      {data ? (
        data.agendas.length === 0 ? (
          <p className={EMPTY_CLASS}>Nicio ordine de zi în lista servită.</p>
        ) : (
          <ol className={LIST_CLASS}>
            {data.agendas.slice(0, 3).map((agenda) => {
              const span = agendaSpan(agenda.sittings)
              const range = formatAgendaDayRange(span.from, span.to)
              return (
                <li key={agenda.agendaKey}>
                  <Link to="/parlament/agenda/$agendaKey" params={{ agendaKey: agenda.agendaKey }} className={cn(ROW_CLASS, 'grid-cols-1 py-3')}>
                    <span className="min-w-0">
                      <span className={TITLE_CLASS}>{range ?? 'Ședință fără dată publicată'}</span>
                      <span className={META_CLASS}>
                        {agendaBodyLabel(isJointSittingTitle(agenda.title))} · {agenda.itemCount} {countedNoun(agenda.itemCount, 'punct', 'puncte')}
                        {agenda.namedBillCount > 0 ? ` · ${String(agenda.namedBillCount)} ${countedNoun(agenda.namedBillCount, 'proiect', 'proiecte')}` : null}
                      </span>
                      {/* 391 of 1,296 agendas carry no approval date: said, so the row does not read as never approved. */}
                      <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                        {agenda.approvedDate === undefined ? 'Fără dată de aprobare publicată' : `Aprobată la ${formatAgendaDay(agenda.approvedDate)}`}
                      </span>
                    </span>
                  </Link>
                </li>
              )
            })}
          </ol>
        )
      ) : isError ? (
        <HubLoadError onRetry={() => void refetch()} />
      ) : isLoading ? (
        <HubPending rows={3} />
      ) : null}
    </Band>
  )
}
