import { describe, expect, it } from 'vitest'
import type { MapSeriesWarning } from '@/lib/map-series/interfaces'
import { refusedSeriesIds } from '@/lib/map-series/refused-series'
import { AdvancedMapAnalyticsUrlStateSchema } from '@/schemas/advanced-map-analytics'
import type { MapViewerModel } from './map-viewer-model'
import { mapViewerSource } from './map-viewer-source'

describe('mapViewerSource', () => {
  const mapState = AdvancedMapAnalyticsUrlStateSchema.parse({
    series: [
      { type: 'line-items-aggregated-yearly', id: 'money' },
      { type: 'ins-series', id: 'ins' },
      { type: 'aggregated-series-calculation', id: 'calc', calculation: { op: 'sum', args: ['money', 'ins'] } },
    ],
  })
  const moneyGap: MapSeriesWarning = { type: 'BUDGET_MAP_COVERAGE', seriesId: 'money', message: 'x', details: { unavailableTerritories: [{ code: '1001' }] } }
  const refusal: MapSeriesWarning = { type: 'INS_MAP_SELECTION_REFUSED', seriesId: 'ins', message: 'x' }
  const notesOf = (warnings: MapSeriesWarning[], activeSeriesId = 'calc') => {
    const model: Partial<MapViewerModel> = { activeSeriesId, mapState, warnings, refusedSeriesIds: refusedSeriesIds(mapState.series, warnings) }
    return mapViewerSource(model as MapViewerModel).notes
  }

  it('tells what the parts of a calculation lack', () => {
    expect(notesOf([moneyGap])).toEqual(['1 place has no value because data is missing for some years.'])
  })

  it('tells only the refusal for a calculation with a refused part, and nothing of it for the other part alone', () => {
    expect(notesOf([moneyGap, refusal])).toEqual(['Serie indisponibilă'])
    expect(notesOf([moneyGap, refusal], 'money')).toEqual(['1 place has no value because data is missing for some years.'])
  })
})
