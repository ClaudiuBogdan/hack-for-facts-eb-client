import { useMemo, type MouseEvent, type ReactNode } from 'react'
import { toGraphqlVoteChamber } from '@/features/parliament/api/graphql/parliament-translate'
import { ParliamentHubVoteActivity } from '@/features/parliament/components/parliament-hub-vote-activity'
import { voteActivityFilterFor } from '@/features/parliament/hooks/parliament-hub-queries'
import { useParliamentVoteActivity } from '@/features/parliament/hooks/use-parliament-data'
import { countedNoun } from '@/features/parliament/lib/list-surface-theme'
import { rollingWindow } from '@/features/parliament/lib/vote-activity-grid'
import { HubPending } from '@/features/statistics/components/hub/hub-chrome'
import { useAfterIdle } from '@/hooks/use-after-idle'
import { cn } from '@/lib/utils'
import type { ParliamentVoteCoverage, ParliamentVotesSearch } from '@/schemas/parliament'
import { TabLink } from './tabs.shared'

/**
 * When the chambers voted: today's twelve-month calendar (the real part, with its coverage notes), and the days
 * with votes as a row of days to step through. Both read `parliamentVoteActivity` with the list's own filters,
 * so a day's number is the number of rows the list gives for it.
 */

/** The list's filters without its day bound or its page: what the calendar counts. Stable while the filters are. */
function useDaySearch(search: ParliamentVotesSearch): ParliamentVotesSearch {
  const { from: _from, to: _to, page: _page, pageSize: _pageSize, ...rest } = search
  const key = JSON.stringify(rest)
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` is the filters' content; `rest` is a new object each render.
  return useMemo(() => ({ ...rest, tab: 'voturi' as const }), [key])
}

/**
 * Today's calendar, as it is. Its squares link to the real list; here a click on one gives the day to the
 * prototype instead. Drawn after the first idle moment, as on the real pages: it reads the reader's clock.
 */
export function VotesCalendar({ search, onDay, cta }: { readonly search: ParliamentVotesSearch; readonly onDay: (day: string) => void; readonly cta: ReactNode }) {
  const ready = useAfterIdle()
  const daySearch = useDaySearch(search)
  const onClickCapture = (event: MouseEvent<HTMLDivElement>) => {
    const link = event.target instanceof Element ? event.target.closest('a') : null
    if (!link) return
    event.preventDefault()
    event.stopPropagation()
    // A square names its day itself (`data-day`); its address carries the same day as `from`.
    const day = link.dataset.day ?? /[?&]from=(\d{4}-\d{2}-\d{2})/.exec(link.getAttribute('href') ?? '')?.[1]
    if (day) onDay(day)
  }
  return (
    <div onClickCapture={onClickCapture} data-votes-calendar>
      {ready ? <ParliamentHubVoteActivity daySearch={daySearch} cta={cta} /> : <HubPending rows={4} />}
    </div>
  )
}

export type VoteDay = {
  readonly date: string
  readonly total: number
  /** False when the day's capture is not confirmed yet: its count is then a floor, not a total. */
  readonly settled: boolean
}

export type VoteDays = {
  /** The days with votes in the last twelve months, the latest first. */
  readonly days: readonly VoteDay[]
  readonly isLoading: boolean
  readonly isError: boolean
  readonly retry: () => void
}

/**
 * Whether a day's count can be read as complete: the calendar's own rule (`parliament-hub-vote-activity.tsx`,
 * `verdictFor`), kept to its yes or no. Every chamber the count sums must be covered, the day must be inside
 * every lane's captured ranges and at or before every lane's settled frontier, and carry no gap.
 */
function settledRule(lanes: readonly ParliamentVoteCoverage[], expected: readonly string[]): (iso: string) => boolean {
  if (lanes.length === 0) return () => false
  const gaps = new Set(lanes.flatMap((lane) => lane.gaps.map((gap) => gap.date)))
  const covered = new Set(lanes.map((lane) => lane.chamber))
  const complete = expected.every((chamber) => covered.has(chamber))
  return (iso) => {
    if (lanes.some((lane) => expected.includes(lane.chamber) && lane.sourceAvailableFrom !== null && iso < lane.sourceAvailableFrom)) return false
    if (gaps.has(iso) || !complete) return false
    if (!lanes.every((lane) => lane.ranges.some((range) => iso >= range.from && iso <= range.to))) return false
    return lanes.every((lane) => lane.finalizedThrough !== null && iso <= lane.finalizedThrough)
  }
}

/** The days with votes under the list's filters, from the same per-year read the calendar makes (one or two years). */
export function useVoteDays(search: ParliamentVotesSearch): VoteDays {
  const window = useMemo(() => rollingWindow({ months: 12, today: new Date() }), [])
  const daySearch = useDaySearch(search)
  const filter = useMemo(() => voteActivityFilterFor(daySearch), [daySearch])
  const primary = useParliamentVoteActivity(window.years[0]!, filter)
  const secondary = useParliamentVoteActivity(window.years[1] ?? window.years[0]!, filter)
  const both = window.years.length > 1
  const chamber = search.chamber
  const days = useMemo(() => {
    // A window over two years is true only when both have answered; half of it would read as days with no votes.
    if (!primary.data || (both && !secondary.data)) return []
    const expected = chamber === undefined || chamber === 'all' ? ['camera_deputatilor', 'senat', 'comun'] : [toGraphqlVoteChamber(chamber)]
    const settled = settledRule([...primary.data.coverage, ...(both ? (secondary.data?.coverage ?? []) : [])], expected)
    const byDate = new Map<string, VoteDay>()
    for (const part of both ? [primary.data, secondary.data] : [primary.data]) {
      for (const day of part?.days ?? []) {
        if (day.total > 0 && day.date >= window.startIso && day.date <= window.endIso) byDate.set(day.date, { date: day.date, total: day.total, settled: settled(day.date) })
      }
    }
    return [...byDate.values()].sort((left, right) => right.date.localeCompare(left.date))
  }, [primary.data, secondary.data, both, chamber, window])
  const isError = primary.isError || (both && secondary.isError)
  return {
    days,
    isLoading: !isError && (primary.isLoading || (both && secondary.isLoading)),
    isError,
    retry: () => {
      void primary.refetch()
      if (both) void secondary.refetch()
    },
  }
}

function chipDay(iso: string): string {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString('ro-RO', { day: 'numeric', month: 'short', timeZone: 'UTC' })
}

/** A day's count; a day not confirmed yet says „at least". */
export function dayCount(day: VoteDay): string {
  const text = `${String(day.total)} ${countedNoun(day.total, 'vot', 'voturi')}`
  return day.settled ? text : `cel puțin ${text}`
}

/**
 * The days with votes, the latest first, as a row to step through: each a link, so a day is an address. The row
 * scrolls sideways on its own; the page does not.
 */
export function DayStrip({ days, selected, limit = 30 }: { readonly days: readonly VoteDay[]; readonly selected: string | undefined; readonly limit?: number }) {
  return (
    <ol className="flex min-w-0 flex-1 overflow-x-auto" aria-label="Zile cu voturi, de la cea mai recentă" data-votes-days>
      {days.slice(0, limit).map((day) => {
        const current = day.date === selected
        return (
          <li key={day.date} className="-ml-px shrink-0 first:ml-0">
            <TabLink
              patch={{ from: day.date, to: day.date }}
              ariaCurrent={current ? 'true' : undefined}
              className={cn('flex min-h-11 flex-col justify-center border px-3 py-1 transition-colors', current ? 'relative border-foreground bg-foreground text-background' : 'bg-background text-foreground hover:bg-muted')}
            >
              <span className="whitespace-nowrap text-sm font-medium leading-tight">{chipDay(day.date)}</span>
              <span className={cn('whitespace-nowrap text-xs tabular-nums leading-tight', current ? 'text-background/80' : 'text-muted-foreground')}>
                {day.total}
                {day.settled ? null : (
                  <>
                    <span aria-hidden="true">+</span>
                    <span className="sr-only"> sau mai multe, zi încă neconfirmată</span>
                  </>
                )}
                <span className="sr-only"> {countedNoun(day.total, 'vot', 'voturi')}</span>
              </span>
            </TabLink>
          </li>
        )
      })}
    </ol>
  )
}
