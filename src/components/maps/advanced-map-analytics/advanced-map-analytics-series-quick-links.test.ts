import { describe, expect, it } from 'vitest'
import type { SeriesConfiguration } from '@/schemas/charts'
import { ensureReportPeriod } from '@/lib/filterUtils'
import { buildExecutionSeriesChartSearch, buildExecutionSeriesTableSearch } from './advanced-map-analytics-series-quick-links'

const series = (report_period?: unknown) =>
  ({ id: 's', type: 'line-items-aggregated-yearly', label: 'Cheltuieli', unit: 'RON', enabled: true, config: {}, filter: { account_category: 'ch', report_period } }) as unknown as SeriesConfiguration

describe('the two links of a map series', () => {
  it('open the same period: every year for a series without one, by name in the ranking (ENT-004)', () => {
    const all = ensureReportPeriod(series().filter)
    expect(buildExecutionSeriesTableSearch(series()).filter.report_period).toEqual(all)
    const [charted] = buildExecutionSeriesChartSearch(series()).chart.series
    expect(ensureReportPeriod((charted as SeriesConfiguration).filter)).toEqual(all)
  })

  it('leave a chosen period as it is', () => {
    const chosen = { type: 'YEAR', selection: { dates: ['2025'] } }
    expect(buildExecutionSeriesTableSearch(series(chosen)).filter.report_period).toEqual(chosen)
  })
})
