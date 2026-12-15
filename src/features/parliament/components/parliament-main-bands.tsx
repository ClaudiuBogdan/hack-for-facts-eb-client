import type { ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { plural, t } from '@lingui/core/macro'
import { useLingui } from '@lingui/react/macro'
import { ArrowUpRight } from 'lucide-react'
import { RuledFrame } from '@/components/landing-skin/ruled-frame'
import { HomeBand, SHOW_MORE_CLASS } from '@/features/procurement/components/home/home-chrome'
import { HUB_CAPTION_CLASS, HubLoadError, HubPending, HubSectionHead } from '@/features/statistics/components/hub/hub-chrome'
import { cn } from '@/lib/utils'
import type { SupportedLocale } from '@/lib/i18n'
import type { ParliamentGroup } from '@/schemas/parliament'
import { HUB_BILLS_SEARCH, HUB_VOTES_BAND_SEARCH, HUB_VOTES_BAND_SIZE } from '../hooks/parliament-hub-queries'
import { useParliamentAgendas, useParliamentBills, useParliamentHub, useParliamentVotes } from '../hooks/use-parliament-data'
import { useParliamentLocale } from '../hooks/use-parliament-locale'
import { getBillCurrentStageLabel } from '../lib/bill-labels'
import { formatSeatSharePercent, formatVoteDayLong, getRecordTitle } from '../lib/formatting'
import { PARLIAMENT_GROUP_FALLBACK_COLOR } from '../lib/group-colors'
import { parliamentSiteKeys } from '../lib/parliament-list-address'
import { PARLIAMENT_ROW_CLASS, PARLIAMENT_ROWS_CLASS } from '../lib/parliament-main-theme'
import { PARLIAMENT_LIST_SECTIONS, parliamentListSection, type ParliamentListSectionId } from '../lib/parliament-sections'
import { AgendaNewest } from './agenda-list-newest'
import { ChamberMark } from './chamber-mark'
import { VoteRegister } from './votes-register-rows'

/**
 * The main page's bands (owner, 10 Dec 2026, variant b of `main-head`), in the page's order: the order of the day
 * opened, the latest votes as their list draws them, bills, members by group, then the six lists as cards. Each is one
 * read, drawn with the hubs' rows or the lists' own blocks. Every body tells three states apart: loading, served but
 * empty, and failed (with a retry): a failed read never prints "there are none".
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

/** The day of the bill's last published step; a bill the source dated nowhere has none (`parliament-mappers.ts`). */
function servedBillDate(lastUpdatedAt: string | undefined, locale: SupportedLocale): string | null {
  return lastUpdatedAt ? formatVoteDayLong(lastUpdatedAt, locale) : null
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
                      <span className={TITLE_CLASS}>{getRecordTitle(bill)}</span>
                      <span className={META_CLASS}>
                        {bill.number} · {getBillCurrentStageLabel(bill)}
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
      {/* The seats always on their own line, so both chambers' bars and rows start at the same height (owner, 10 Dec 2026). */}
      <h3 id={headingId} className={HUB_CAPTION_CLASS}>
        <ChamberMark chamber={chamber} />
        <span className="block font-normal tabular-nums text-muted-foreground">{plural(seats, { one: '# loc ocupat', few: '# locuri ocupate', other: '# de locuri ocupate' })}</span>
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
 * The newest order of the day, opened (owner, 10 Dec 2026, variant b): the block the agenda list stands on top of its
 * ledger (`AgendaNewest`), under this band's title. The list features the first agenda of its unfiltered first page:
 * the band reads the same, so both pages show the same sitting.
 */
export function ParliamentAgendaBand() {
  const { data, isLoading, isError, refetch } = useParliamentAgendas(1)
  const newest = data?.agendas[0]
  return (
    <Band
      id="agenda"
      title={t`Ordinea de zi`}
      lede={t`Ce și-a propus plenul Camerei Deputaților să ia în discuție. O ordine de zi este un plan, nu o consemnare a ce s-a votat.`}
      more={t`Toate ordinile de zi`}
    >
      {newest ? (
        <AgendaNewest agenda={newest} headingLevel={3} idPrefix="parlament-main-agenda" />
      ) : data ? (
        <p className={EMPTY_CLASS}>{t`Nicio ordine de zi în lista servită.`}</p>
      ) : isError ? (
        <HubLoadError onRetry={() => void refetch()} />
      ) : isLoading ? (
        <HubPending rows={6} />
      ) : null}
    </Band>
  )
}

/**
 * The latest votes as the votes list draws them (`VoteRegister`): under their day, then under the chamber, each row
 * with its division number, title, abstentions and the thumbs over the tally bar. One light read, the newest votes of
 * all chambers together (`HUB_VOTES_BAND_SEARCH`); the list's own read is left to the list.
 */
export function ParliamentVotesBand() {
  const { data, isLoading, isError, refetch } = useParliamentVotes(HUB_VOTES_BAND_SEARCH)
  return (
    <Band
      id="voturi"
      title={t`Voturile din ultimele ședințe`}
      lede={t`Ce s-a votat în ultimele ședințe ale celor două camere, pe zile: câți au votat pentru, câți împotrivă și câți s-au abținut.`}
      more={t`Toate voturile`}
    >
      {data ? (
        data.votes.length === 0 ? (
          <p className={EMPTY_CLASS}>{t`Niciun vot înregistrat.`}</p>
        ) : (
          <VoteRegister votes={data.votes} byChamber headingLevel={3} />
        )
      ) : isError ? (
        <HubLoadError onRetry={() => void refetch()} />
      ) : isLoading ? (
        <HubPending rows={HUB_VOTES_BAND_SIZE} />
      ) : null}
    </Band>
  )
}

/**
 * The six lists once more at the page's end (owner, 10 Dec 2026: "the view also on the end of main"), as the elections
 * and legislation hubs close: each list's title and its own sentence, the lists' own words, no numbers.
 */
export function ParliamentAllPagesBand() {
  const { i18n } = useLingui()
  const titleId = 'parlament-main-pages-title'
  return (
    <section aria-labelledby={titleId} className="border-b" data-parliament-all-pages>
      <RuledFrame className="py-14 sm:py-20">
        <HubSectionHead titleId={titleId} title={t`Toate paginile Parlamentului`} />
        <ul className="mt-8 grid gap-px border bg-border/70 sm:grid-cols-2 lg:grid-cols-3" data-reveal>
          {PARLIAMENT_LIST_SECTIONS.map((section) => (
            <li key={section.id}>
              <Link to={section.path} search={parliamentSiteKeys as never} className="group relative block h-full bg-background p-5 transition-colors hover:bg-muted/40">
                <span className="block pr-6 text-base font-semibold tracking-tight text-foreground">{i18n._(section.title)}</span>
                <span className="mt-1.5 block text-sm leading-relaxed text-muted-foreground">{i18n._(section.lede)}</span>
                <ArrowUpRight aria-hidden="true" className="absolute right-4 top-5 size-4 text-muted-foreground transition-colors group-hover:text-foreground" />
              </Link>
            </li>
          ))}
        </ul>
      </RuledFrame>
    </section>
  )
}
