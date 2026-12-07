import { describe, expect, it } from 'vitest'
import { AdvancedMapAnalyticsUrlStateSchema, createDefaultAdvancedMapAnalyticsSeries, type MapSupportedSeries } from '@/schemas/advanced-map-analytics'
import { mapViewerTitleMeta } from './map-viewer-title-meta'

function execution(id: string, start: string, end = start): MapSupportedSeries {
  const series = createDefaultAdvancedMapAnalyticsSeries('line-items-aggregated-yearly') as MapSupportedSeries & { filter: Record<string, unknown> }
  return { ...series, id, filter: { ...series.filter, report_period: { type: 'YEAR', selection: { interval: { start, end } } } } } as MapSupportedSeries
}

function meta(all: readonly MapSupportedSeries[], activeSeriesId: string, unit: string | undefined) {
  return mapViewerTitleMeta({
    series: all.map((definition) => ({ id: definition.id, label: definition.id, unit, definition })),
    activeSeriesId,
    mapState: AdvancedMapAnalyticsUrlStateSchema.parse({ series: all }),
  })
}

describe('mapViewerTitleMeta', () => {
  it('is the active series’ year and unit', () => {
    expect(meta([execution('expenses', '2025')], 'expenses', 'RON')).toBe('2025 · RON')
  })

  it('names a span of years, and leaves out a missing unit', () => {
    expect(meta([execution('expenses', '2021', '2025')], 'expenses', undefined)).toBe('2021–2025')
  })

  it('takes the period of the series a grouped series is made from', () => {
    const grouped = { ...createDefaultAdvancedMapAnalyticsSeries('map-grouped-value-series'), id: 'zones', sourceSeriesId: 'expenses' } as MapSupportedSeries
    expect(meta([grouped, execution('expenses', '2024')], 'zones', 'RON')).toBe('2024 · RON')
  })

  it('leaves out a period the series disagree on, and gives nothing when nothing is known', () => {
    const calc = { ...createDefaultAdvancedMapAnalyticsSeries('aggregated-series-calculation'), id: 'ratio', calculation: { op: 'divide', args: ['a', 'b'] } } as MapSupportedSeries
    expect(meta([calc, execution('a', '2024'), execution('b', '2025')], 'ratio', '%')).toBe('%')
    expect(meta([calc, execution('a', '2024'), execution('b', '2025')], 'ratio', ' ')).toBeUndefined()
  })
})
