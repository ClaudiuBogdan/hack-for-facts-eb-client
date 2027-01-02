import { describe, expect, it } from 'vitest'
import { AdvancedMapAnalyticsUrlStateSchema } from '@/schemas/advanced-map-analytics'
import { refusedSeriesIds, seriesLineage } from './refused-series'

describe('seriesLineage', () => {
  const series = AdvancedMapAnalyticsUrlStateSchema.parse({
    series: [
      { type: 'map-grouped-value-series', id: 'grouped', sourceSeriesId: 'base', groupWorkspaceId: 'ws' },
      { type: 'uploaded-map-dataset', id: 'base', datasetPublicId: '00000000-0000-4000-8000-000000000000' },
      { type: 'aggregated-series-calculation', id: 'calc', calculation: { op: 'divide', args: ['grouped', { op: 'sum', args: ['base', 2, 'calc'] }] } },
    ],
  }).series

  it('walks grouped sources and calculation operands, each series once, the active one first', () => {
    expect(seriesLineage('calc', series).map((entry) => entry.id)).toEqual(['calc', 'grouped', 'base'])
  })

  it('is empty for a series the map does not hold', () => {
    expect(seriesLineage('gone', series)).toEqual([])
    expect(seriesLineage(undefined, series)).toEqual([])
  })
})

describe('refusedSeriesIds', () => {
  const { series } = AdvancedMapAnalyticsUrlStateSchema.parse({
    series: [
      { type: 'ins-series', id: 'refused' },
      { type: 'ins-series', id: 'accepted' },
      { type: 'map-grouped-value-series', id: 'grouped', sourceSeriesId: 'refused', groupWorkspaceId: 'ws' },
      { type: 'aggregated-series-calculation', id: 'calc', calculation: { op: 'divide', args: ['accepted', 'grouped'] } },
      { type: 'aggregated-series-calculation', id: 'other', calculation: { op: 'sum', args: ['accepted', 1] } },
    ],
  })

  it.each(['INS_MAP_SELECTION_REFUSED', 'BUDGET_MAP_SELECTION_REFUSED'])('holds the refused series and every series made from it (%s)', (type) => {
    expect([...refusedSeriesIds(series, [{ type, seriesId: 'refused', message: 'x' }])]).toEqual(['refused', 'grouped', 'calc'])
  })

  it('is empty when the API refused none', () => {
    expect(refusedSeriesIds(series, [{ type: 'INS_MAP_COVERAGE', seriesId: 'refused', message: 'x' }]).size).toBe(0)
    expect(refusedSeriesIds(series).size).toBe(0)
  })
})
