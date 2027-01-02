import { useNavigate, useSearch } from '@tanstack/react-router'
import { EU, MEMBERS, getYears, latestCommonYear, type MetricId } from '@/features/eurostat/model'
import { metricList } from './labels'
import { useSeriesOf } from './publication'

export type View = 'chart' | 'map'
type Choice = {
  readonly indicator?: MetricId
  readonly peer?: string
  readonly year?: number
  readonly view?: 'map'
}

/**
 * The address holds the choice (`indicator`, `peer`, `year`, `view`) and is never written on load: an absent or unusable value
 * reads as the default. An unusable one is also reported in `invalid`, and leaves the address only through `repairLink`
 * or a new choice of that field. A year is in the address only when the reader chose it, and then it stays through a change of
 * peer or indicator, even where a value is missing.
 *
 * The release is chosen above the page, so a choice here never changes it. The state is the same on `/eurostat/$code`,
 * where `datasetCode` keeps to the indicators of one dataset, and in the gallery, which has them all at one address.
 */
export function useExplorer(datasetCode?: string) {
  const search = useSearch({ strict: false }) as Readonly<Record<string, unknown>>
  const navigate = useNavigate()
  const seriesOf = useSeriesOf()

  const view: View = search.view === 'map' ? 'map' : 'chart'
  const allMetrics = metricList()
  const metrics = datasetCode ? allMetrics.filter((item) => item.code.toUpperCase() === datasetCode) : allMetrics
  const chosenMetric = metrics.find(({ id }) => id === search.indicator)
  const metric = chosenMetric ?? metrics[0]
  const chosenPeer = [EU, ...MEMBERS].find((geo) => geo === search.peer && geo !== 'RO')
  const peer = chosenPeer ?? EU
  const series = seriesOf(metric.id)

  const years = getYears(series)
  const rawYear = search.year
  const yearText = typeof rawYear === 'number' || typeof rawYear === 'string' ? String(rawYear) : ''
  const chosenYear = /^\d{4}$/u.test(yearText) ? Number(yearText) : undefined
  const year = chosenYear !== undefined && years.includes(chosenYear) ? chosenYear : latestCommonYear(series, peer)

  // An absent field is a default, not a fault. A well-formed year outside the data is `missingYear`, not invalid.
  const invalid = {
    indicator: search.indicator !== undefined && chosenMetric === undefined,
    peer: search.peer !== undefined && chosenPeer === undefined,
    year: rawYear !== undefined && chosenYear === undefined,
    view: search.view !== undefined && search.view !== 'map' && search.view !== 'chart',
  }

  const go = (next: Choice, replace: boolean) =>
    void navigate({
      state: ({ eurostatQuery }) => ({ eurostatQuery }),
      to: '.',
      search: (previous: Record<string, unknown>) => ({ ...previous, ...next }),
      replace,
      resetScroll: false,
    })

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
        state: ({ eurostatQuery }) => ({ eurostatQuery }),
        to: '.',
        search: (previous: Record<string, unknown>) => ({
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
      const code = allMetrics.find((item) => item.id === indicator)?.code.toUpperCase()
      if (datasetCode && code && code !== datasetCode) {
        void navigate({
          state: ({ eurostatQuery }) => ({ eurostatQuery }),
          to: '/eurostat/$code',
          params: { code },
          search: (previous: Record<string, unknown>) => ({
            ...previous,
            snapshot: undefined,
            indicator,
            ...(movesYear ? { year: nextYear } : {}),
          }),
        })
        return
      }
      if (isNew || movesYear) go({ indicator, ...(movesYear ? { year: nextYear } : {}) }, !isNew)
    },
    setPeer: (next: string) => go({ peer: next }, true),
    setView: (next: View) => go({ view: next === 'map' ? 'map' : undefined }, false),
    setYear: (next: number) => go({ year: next }, true),
  }
}

export type Explorer = ReturnType<typeof useExplorer>
