import { getAllDependencies } from '@/lib/chart-calculation-utils'
import type { Chart, Series } from '@/schemas/charts'

const FILTERED_TYPES: readonly Series['type'][] = ['line-items-aggregated-yearly', 'commitments-analytics']

/**
 * The series that hold the amounts their filters pick, and the calculations that read only such series: empty, they
 * say that nothing matches, not that something is wrong with the data.
 */
export function filteredSeriesIds(chart: Pick<Chart, 'series'>): Set<string> {
  const filtered = chart.series.filter((series) => {
    const sources = getAllDependencies(series, chart).filter((source) => source.type !== 'aggregated-series-calculation')
    return sources.length > 0 && sources.every((source) => FILTERED_TYPES.includes(source.type))
  })
  return new Set(filtered.map((series) => series.id))
}
