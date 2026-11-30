import type { Series } from '@/schemas/charts'
import { getAllDependencies } from '@/lib/chart-calculation-utils'
import { getCompaniesDependentSeriesIds } from '@/lib/companies-chart-guards'

/** INS Tempo, where every INS series is read from. */
export const INS_TEMPO_URL = 'http://statistici.insse.ro:8077/tempo-online/'

/**
 * Whose data the chart draws: its enabled series and every series an enabled
 * calculation reads, at any depth (a disabled operand included). Own data,
 * constants and built-in datasets name no publisher.
 */
export function chartSources(series: Series[]): { readonly budget: boolean; readonly companies: boolean; readonly ins: boolean } {
  const drawn = series.filter((item) => item.enabled)
  const read = drawn.flatMap((item) => (item.type === 'aggregated-series-calculation' ? [item, ...getAllDependencies(item, { series })] : [item]))
  const companies = getCompaniesDependentSeriesIds(series)
  return {
    budget: read.some((item) => item.type === 'line-items-aggregated-yearly' || item.type === 'commitments-analytics'),
    companies: drawn.some((item) => companies.has(item.id)),
    ins: read.some((item) => item.type === 'ins-series'),
  }
}
