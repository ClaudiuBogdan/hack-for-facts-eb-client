import type { Series } from '@/schemas/charts'
import { getAllDependencies } from '@/lib/chart-calculation-utils'
import { getCompaniesDependentSeriesIds } from '@/lib/companies-chart-guards'

/**
 * Whose data the chart draws: its enabled series and every series an enabled
 * calculation reads, at any depth (a disabled operand included).
 */
export function chartSources(series: Series[]): { readonly budget: boolean; readonly companies: boolean } {
  const drawn = series.filter((item) => item.enabled)
  const read = drawn.flatMap((item) => (item.type === 'aggregated-series-calculation' ? [item, ...getAllDependencies(item, { series })] : [item]))
  const companies = getCompaniesDependentSeriesIds(series)
  return {
    budget: read.some((item) => item.type === 'line-items-aggregated-yearly' || item.type === 'commitments-analytics'),
    companies: drawn.some((item) => companies.has(item.id)),
  }
}
