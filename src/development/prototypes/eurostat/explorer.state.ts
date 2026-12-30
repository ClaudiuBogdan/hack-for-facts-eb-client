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
import { fetchRequest, requestMetrics, savedSeries } from './data'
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
 * reads as the default. An unusable one is also reported in `invalid`, and leaves the address only through `repairLink`
 * or a new choice of that field. A year is in the address only when the reader chose it, and then it stays through a change of
 * peer or indicator, even where a value is missing.
 *
 * The saved copy is what the server and the first client render show. A live answer replaces it only once it has
 * arrived whole; a failed one leaves what is shown in place. Refresh and restore act on a whole Eurostat request, so
 * indicators that arrive together (deficit and debt, for example) are never shown from two releases.
 */
export function useExplorer() {
  const search = route.useSearch()
  const navigate = route.useNavigate()

  const view: View = search.view === 'map' ? 'map' : 'chart'
  const metrics = metricList()
  const chosenMetric = metrics.find(({ id }) => id === search.indicator)
  const metric = chosenMetric ?? metrics[0]
  const chosenPeer = [EU, ...MEMBERS].find((geo) => geo === search.peer && geo !== 'RO')
  const peer = chosenPeer ?? EU

  const saved = savedSeries(metric.id)
  const together = requestMetrics(metric.id)

  const queryClient = useQueryClient()
  // One entry per Eurostat request, so the indicators of one response change version together.
  const queryKey = ['development', 'eurostat', saved.url]
  const live = useQuery({
    queryKey,
    queryFn: ({ signal }) => fetchRequest(metric.id, signal),
    enabled: false,
    retry: false,
    // Kept for the visit: an expired answer would put the saved copy back without a word.
    gcTime: Infinity,
    // Offline, the default mode pauses the request without a word; this one fails and says so.
    networkMode: 'always',
  })
  const answer = live.data?.find(({ id }) => id === metric.id)
  const series = answer ?? saved

  const years = getYears(series)
  const rawYear: unknown = search.year
  const yearText = typeof rawYear === 'number' || typeof rawYear === 'string' ? String(rawYear) : ''
  const chosenYear = /^\d{4}$/u.test(yearText) ? Number(yearText) : undefined
  const year =
    chosenYear !== undefined && years.includes(chosenYear) ? chosenYear : latestCommonYear(series, peer)

  // An absent field is a default, not a fault. A well-formed year outside the data is `missingYear`, not invalid.
  const invalid = {
    indicator: search.indicator !== undefined && chosenMetric === undefined,
    peer: search.peer !== undefined && chosenPeer === undefined,
    year: rawYear !== undefined && chosenYear === undefined,
    view: search.view !== undefined && search.view !== 'map' && search.view !== 'chart',
  }

  const go = (next: Choice, replace: boolean) =>
    void navigate({ search: (previous) => ({ ...previous, ...next }), replace, resetScroll: false })

  return {
    metric,
    view,
    series,
    peer,
    year,
    years,
    /** The year the address holds, even one outside the data; undefined while the year follows the default. */
    pinnedYear: chosenYear,
    /** The chosen year, when the shown data does not reach it. */
    missingYear: chosenYear === year ? undefined : chosenYear,
    /** The fields the address asks for with a value that cannot be used; each shows its default. */
    invalid,
    /**
     * Writes what is shown over each invalid field, so the address keeps naming it when the defaults move on. The chart
     * is named by no `view`. The rest of the address stays, hash and omitted fields included.
     */
    repairLink: () =>
      void navigate({
        search: (previous) => ({
          ...previous,
          ...(invalid.indicator ? { indicator: metric.id } : {}),
          ...(invalid.peer ? { peer } : {}),
          ...(invalid.year ? { year } : {}),
          ...(invalid.view ? { view: undefined } : {}),
        }),
        hash: true,
        hashScrollIntoView: false,
        replace: true,
        resetScroll: false,
      }),
    /**
     * A new indicator is a new page to go back from; the peer and the year adjust the one in view.
     * Without `nextYear`, the address keeps the year it has.
     */
    setMetric: (indicator: MetricId, nextYear?: number) => {
      const isNew = indicator !== metric.id || invalid.indicator
      const movesYear = nextYear !== undefined && nextYear !== chosenYear
      if (isNew || movesYear) go({ indicator, ...(movesYear ? { year: nextYear } : {}) }, !isNew)
    },
    setPeer: (next: string) => go({ peer: next }, true),
    setView: (next: View) => go({ view: next === 'map' ? 'map' : undefined }, false),
    setYear: (next: number) => go({ year: next }, true),
    live: {
      shown: answer !== undefined,
      pending: live.isFetching,
      error: live.isFetching ? undefined : live.error?.message,
      /** Counted for the indicator in view only. */
      changes: answer ? countChanges(saved, answer) : 0,
      /** The other indicators that a refresh or a restore changes too. */
      siblings: metrics.filter(({ id }) => id !== metric.id && together.includes(id)),
      refresh: () => void live.refetch(),
      /** Drops the live answer, so the saved copies show again. A disabled query is not asked again by a reset. */
      restore: () => void queryClient.resetQueries({ queryKey, exact: true }),
    },
  }
}

export type Explorer = ReturnType<typeof useExplorer>
