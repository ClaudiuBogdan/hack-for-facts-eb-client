import { describe, expect, it } from 'vitest'
import { createDefaultAdvancedMapAnalyticsSeries, type GeoJsonDatasetKey, type MapSupportedSeries } from '@/schemas/advanced-map-analytics'
import { seriesPeriodText } from './map-viewer-series-period'

function population(datasetKey: GeoJsonDatasetKey, year?: number): MapSupportedSeries {
  return { ...createDefaultAdvancedMapAnalyticsSeries('geojson-dataset-series'), id: 'population', datasetKey, year } as MapSupportedSeries
}

describe('seriesPeriodText', () => {
  it('names the year of an annual population', () => {
    expect(seriesPeriodText('population', [population('annualPopulation', 2026)])).toBe('2026')
  })

  it('does not give the 2021 census the year chosen earlier for the annual population', () => {
    expect(seriesPeriodText('population', [population('insPop2021', 2026)])).toBeUndefined()
  })
})
