import type { ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { plural, t } from '@lingui/core/macro'
import { HomeBand, SHOW_MORE_CLASS } from '@/features/procurement/components/home/home-chrome'
import { HUB_CAPTION_CLASS, HubLoadError, HubPending, HubSectionHead } from '@/features/statistics/components/hub/hub-chrome'
import { cn } from '@/lib/utils'
import type { SupportedLocale } from '@/lib/i18n'
import type { ParliamentGroup } from '@/schemas/parliament'
import { HUB_BILLS_SEARCH } from '../hooks/parliament-hub-queries'
import { useParliamentAgendas, useParliamentBills, useParliamentHub } from '../hooks/use-parliament-data'
import { useParliamentLocale } from '../hooks/use-parliament-locale'
import { agendaSpan, formatAgendaDay, formatAgendaDayRange, isJointSittingTitle } from '../lib/agenda-format'
import { formatSeatSharePercent, formatVoteDayLong } from '../lib/formatting'
import { PARLIAMENT_GROUP_FALLBACK_COLOR } from '../lib/group-colors'
import { parliamentSiteKeys } from '../lib/parliament-list-address'
import { PARLIAMENT_ROW_CLASS, PARLIAMENT_ROWS_CLASS } from '../lib/parliament-main-theme'
import { parliamentListSection, type ParliamentListSectionId } from '../lib/parliament-sections'
import { ChamberMark } from './chamber-mark'

/**
 * The main page's bands, in the bar's order (owner, 9 Dec 2026; prototype `main-page`, variant `sub`): bills, members
 * by group, the order of the day. Each is one read the main page already made, drawn with the hubs' rows. Every body
 * tells three states apart: loading, served but empty, and failed (with a retry): a failed read never prints "there
 * are none". Votes are in the head; transcripts and committees stay as bar entries.
 */

// The hubs' band grid (`justice-hub-bands.tsx`): the head on five columns, the body on seven.
const BAND_GRID = 'grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-8'
const EMPTY_CLASS = 'border-y py-4 text-sm text-muted-foreground'
const TITLE_CLASS = 'line-clamp-2 text-sm font-medium leading-snug text-foreground group-hover:underline group-hover:underline-offset-4'
const META_CLASS = 'mt-1 block truncate text-xs text-muted-foreground'

function Band({
  id,
  title,
  lede,
  more,
  children,
}: {
  readonly id: ParliamentListSectionId
  readonly title: string
  readonly lede: ReactNode
  readonly more: string
  readonly children: ReactNode
}) {
  const titleId = `parlament-main-${id}-title`
  return (
    <HomeBand id={id} labelledBy={titleId}>
      <div className={BAND_GRID}>
        <div className="min-w-0 lg:col-span-5">
          <HubSectionHead titleId={titleId} title={title} lede={lede} />
        </div>
        <div className="min-w-0 lg:col-span-7" data-reveal>
          {children}
          <Link to={parliamentListSection(id).path} search={parliamentSiteKeys as never} className={SHOW_MORE_CLASS}>
            {more}
            <span aria-hidden="true">&nbsp;→</span>
          </Link>
        </div>
      </div>
    </HomeBand>
  )
}

/**
 * A bill with no published date is given 1 January of its year by the data layer (`parliament-mappers.ts`), and a
 * real 1 January reads the same. Until the data layer keeps the two apart, such a date is not printed.
 */
function servedBillDate(lastUpdatedAt: string, locale: SupportedLocale): string | null {
  return /^\d{4}-01-01T00:00:00\+03:00$/u.test(lastUpdatedAt) ? null : formatVoteDayLong(lastUpdatedAt, locale)
}

/** The four bills that moved last: `parliamentBills`, first page of four (the read the main page has always made). */
export function ParliamentBillsBand() {
  const { data, isLoading, isError, refetch } = useParliamentBills(HUB_BILLS_SEARCH)
  const locale = useParliamentLocale()
  return (
    <Band
      id="proiecte"
      title={t`Proiecte de lege`}
      lede={t`Proiectele și propunerile legislative care s-au mișcat cel mai recent, cu etapa la care au ajuns.`}
      more={t`Toate proiectele de lege`}
    >
      {data ? (
        data.bills.length === 0 ? (
          <p className={EMPTY_CLASS}>{t`Niciun proiect de lege în lista servită.`}</p>
        ) : (
          <ol className={PARLIAMENT_ROWS_CLASS}>
            {data.bills.map((bill) => {
              const date = servedBillDate(bill.lastUpdatedAt, locale)
              return (
                <li key={bill.billId}>
                  <Link
                    to="/parlament/proiecte/$billId"
                    params={{ billId: bill.billId }}
                    search={parliamentSiteKeys as never}
                    className={cn(PARLIAMENT_ROW_CLASS, 'grid-cols-1 py-3 sm:grid-cols-[minmax(0,1fr)_auto]')}
                  >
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
const UNAFFILIATED_ID = /^neafiliat/u

function ChamberGroups({ chamber, groups, seats }: { readonly chamber: 'camera' | 'senat'; readonly groups: readonly ParliamentGroup[]; readonly seats: number }) {
  // Largest first, the unaffiliated members last: they are not a group.
  const rows = [...groups].sort(
    (left, right) => Number(UNAFFILIATED_ID.test(left.groupId)) - Number(UNAFFILIATED_ID.test(right.groupId)) || right.memberCount - left.memberCount,
  )
  const headingId = `parlament-main-groups-${chamber}`
  const locale = useParliamentLocale()
  return (
    <div className="min-w-0">
      <h3 id={headingId} className={cn(HUB_CAPTION_CLASS, 'flex flex-wrap items-baseline gap-x-2')}>
        <ChamberMark chamber={chamber} />
        <span className="font-normal tabular-nums text-muted-foreground">{plural(seats, { one: '# loc ocupat', few: '# locuri ocupate', other: '# de locuri ocupate' })}</span>
      </h3>
      {/* The proportion at a glance; the rows under it say the same in words and figures. */}
      <div className="mt-3 flex h-2.5 gap-px" aria-hidden="true">
        {seats > 0
          ? rows.map((group) => (
              <span key={group.groupId} style={{ width: `${(group.memberCount / seats) * 100}%`, backgroundColor: group.color ?? PARLIAMENT_GROUP_FALLBACK_COLOR }} />
            ))
          : null}
      </div>
      <ul aria-labelledby={headingId} className={cn('mt-3', PARLIAMENT_ROWS_CLASS)}>
        {rows.map((group) => (
          <li key={group.groupId}>
            <Link to="/parlament/grupuri/$groupId" params={{ groupId: group.groupId }} search={parliamentSiteKeys as never} className={cn(PARLIAMENT_ROW_CLASS, 'items-center py-2')}>
              <span className="flex min-w-0 items-center gap-2.5">
                <span aria-hidden="true" className="size-2.5 shrink-0 rounded-[2px]" style={{ backgroundColor: group.color ?? PARLIAMENT_GROUP_FALLBACK_COLOR }} />
                <span className="truncate text-sm text-foreground group-hover:underline group-hover:underline-offset-4">{group.name}</span>
              </span>
              <span className="whitespace-nowrap text-right text-sm tabular-nums">
                <span className="font-semibold text-foreground">{group.memberCount}</span>
                <span className="ml-2 inline-block w-10 text-xs text-muted-foreground">{formatSeatSharePercent(group.memberCount, seats, locale)}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** Seats per group in each chamber: the hub's groups read, the current seats. No roster is read. */
export function ParliamentMembersBand() {
  const { data, isLoading, isError, refetch } = useParliamentHub()
  const hasUnaffiliated = data?.groups.some((group) => UNAFFILIATED_ID.test(group.groupId)) ?? false
  return (
    <Band
      id="grupuri"
      title={t`Parlamentari`}
      lede={t`Câte locuri ocupă fiecare grup parlamentar în Camera Deputaților și în Senat.`}
      more={t`Toți parlamentarii`}
    >
      {data ? (
        data.groups.length === 0 ? (
          <p className={EMPTY_CLASS}>{t`Niciun grup parlamentar în lista servită.`}</p>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-8 sm:grid-cols-2">
              {(['camera', 'senat'] as const).map((chamber) => (
                <ChamberGroups
                  key={chamber}
                  chamber={chamber}
                  groups={data.groups.filter((group) => group.chamber === chamber)}
                  seats={data.memberCountByChamber[chamber]}
                />
              ))}
            </div>
            {hasUnaffiliated ? (
              <p className="mt-3 text-xs leading-relaxed text-muted-foreground">{t`Parlamentarii neafiliați nu formează un grup; sunt numărați separat.`}</p>
            ) : null}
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

/**
 * Who sat, in the page's language. The agenda pages print `agendaBodyLabel`, Romanian only; the main page is read in
 * English too. The plenary of the Chamber, or a joint sitting (the source calls 220 of 1,297 agendas joint).
 */
function agendaBody(joint: boolean): string {
  return joint ? t`Ședință comună · Camera Deputaților și Senatul` : t`Camera Deputaților`
}

/** The three latest orders of the day: `ParliamentAgendas`, first page (twenty rows), three shown. */
export function ParliamentAgendaBand() {
  const { data, isLoading, isError, refetch } = useParliamentAgendas(1)
  const locale = useParliamentLocale()
  return (
    <Band
      id="agenda"
      title={t`Ordinea de zi`}
      lede={t`Ce și-a propus plenul Camerei Deputaților să ia în discuție. O ordine de zi este un plan, nu o consemnare a ce s-a votat.`}
      more={t`Toate ordinile de zi`}
    >
      {data ? (
        data.agendas.length === 0 ? (
          <p className={EMPTY_CLASS}>{t`Nicio ordine de zi în lista servită.`}</p>
        ) : (
          <ol className={PARLIAMENT_ROWS_CLASS}>
            {data.agendas.slice(0, 3).map((agenda) => {
              const span = agendaSpan(agenda.sittings)
              const range = formatAgendaDayRange(span.from, span.to, locale)
              const items = plural(agenda.itemCount, { one: '# punct', few: '# puncte', other: '# de puncte' })
              const bills = plural(agenda.namedBillCount, { one: '# proiect', few: '# proiecte', other: '# de proiecte' })
              return (
                <li key={agenda.agendaKey}>
                  <Link
                    to="/parlament/agenda/$agendaKey"
                    params={{ agendaKey: agenda.agendaKey }}
                    search={parliamentSiteKeys as never}
                    className={cn(PARLIAMENT_ROW_CLASS, 'grid-cols-1 py-3')}
                  >
                    <span className="min-w-0">
                      <span className={TITLE_CLASS}>{range ?? t`Ședință fără dată publicată`}</span>
                      <span className={META_CLASS}>
                        {agendaBody(isJointSittingTitle(agenda.title))} · {items}
                        {agenda.namedBillCount > 0 ? ` · ${bills}` : null}
                      </span>
                      {/* Many agendas carry no approval date: said, so the row does not read as never approved. */}
                      <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                        {agenda.approvedDate === undefined ? t`Fără dată de aprobare publicată` : t`Aprobată la ${formatAgendaDay(agenda.approvedDate, locale)}`}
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
