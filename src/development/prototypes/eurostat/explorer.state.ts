import { useQuery, useQueryClient } from '@tanstack/react-query'
import { getRouteApi } from '@tanstack/react-router'
import {
  EU,
  MEMBERS,
  getPoint,
  getYears,
  latestCommonYear,
  type MetricId,
  type Series,
} from '@/features/eurostat/model'
import { fetchSeries, savedSeries } from './data'
import { metricList } from './labels'

export type View = 'chart' | 'map'
type Choice = {
  readonly indicator?: MetricId
  readonly peer?: string
  readonly year?: number
  readonly view?: 'map'
}

const route = getRouteApi('/development/$')

/** Values or flags that differ between two copies of a series, whichever copy has the row. */
function countChanges(before: Series, after: Series): number {
  const cells = new Map(
    [...before.observations, ...after.observations].map((row) => [`${row.geo}-${row.year}`, row])
  )
  return [...cells.values()].filter(({ geo, year }) => {
    const a = getPoint(before, geo, year)
    const b = getPoint(after, geo, year)
    return a.value !== b.value || a.flag !== b.flag
  }).length
}

/**
 * The address holds the choice (`indicator`, `peer`, `year`, `view`) and is never written on load: an absent or unusable value
 * reads as the default. A year is in the address only when the reader chose it, and then it stays through a change of
 * peer or indicator, even where a value is missing.
 *
 * The saved copy is what the server and the first client render show. A live answer replaces it only once it has
 * arrived whole; a failed one leaves what is shown in place.
 */
export function useExplorer() {
  const search = route.useSearch()
  const navigate = route.useNavigate()

  const view: View = search.view === 'map' ? 'map' : 'chart'
  const metrics = metricList()
  const metric = metrics.find(({ id }) => id === search.indicator) ?? metrics[0]
  const peer = MEMBERS.find((geo) => geo === search.peer && geo !== 'RO') ?? EU

  const queryClient = useQueryClient()
  const queryKey = ['development', 'eurostat', metric.id]
  const live = useQuery({
    queryKey,
    queryFn: ({ signal }) => fetchSeries(metric.id, signal),
    enabled: false,
    retry: false,
    // Offline, the default mode pauses the request without a word; this one fails and says so.
    networkMode: 'always',
  })
  const saved = savedSeries(metric.id)
  const series = live.data ?? saved

  const years = getYears(series)
  const chosenYear = /^\d{4}$/u.test(String(search.year)) ? Number(search.year) : undefined
  const year =
    chosenYear !== undefined && years.includes(chosenYear) ? chosenYear : latestCommonYear(series, peer)

  const go = (next: Choice, replace: boolean) =>
    void navigate({ search: (previous) => ({ ...previous, ...next }), replace, resetScroll: false })

  return {
    metric,
    view,
    series,
    peer,
    year,
    years,
    /** The chosen year, when the shown data does not reach it. */
    missingYear: chosenYear === year ? undefined : chosenYear,
    // A new indicator is a new page to go back from; the peer and the year adjust the one in view.
    setMetric: (indicator: MetricId) => {
      if (indicator !== metric.id) go({ indicator }, false)
    },
    setPeer: (next: string) => go({ peer: next }, true),
    setView: (next: View) => go({ view: next === 'map' ? 'map' : undefined }, false),
    setYear: (next: number) => go({ year: next }, true),
    live: {
      shown: live.data !== undefined,
      pending: live.isFetching,
      error: live.isFetching ? undefined : live.error?.message,
      changes: live.data ? countChanges(saved, live.data) : 0,
      refresh: () => void live.refetch(),
      /** Drops the live answer, so the saved copy shows again. A disabled query is not asked again by a reset. */
      restore: () => void queryClient.resetQueries({ queryKey, exact: true }),
    },
  }
}

export type Explorer = ReturnType<typeof useExplorer>
