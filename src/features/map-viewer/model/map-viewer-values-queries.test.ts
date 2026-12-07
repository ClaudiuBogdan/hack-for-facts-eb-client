import { describe, expect, it } from 'vitest'
import { advancedMapDatasetPublicDetailQueryOptions } from '@/features/advanced-map-datasets/hooks/use-advanced-map-datasets'
import { isFailedMapValuesQuery } from './map-viewer-values-queries'

const query = (queryKey: readonly unknown[], status: 'error' | 'success' = 'error') => ({ queryKey, state: { status } }) as Parameters<typeof isFailedMapValuesQuery>[0]

describe('isFailedMapValuesQuery (Astra r2 8)', () => {
  it('is a failed series-data, population or shapes query of the map’s view type', () => {
    expect(isFailedMapValuesQuery(query(['advanced-map-analytics-series-data', 'UAT', 'anonymous', 'hash', '[]']), 'UAT')).toBe(true)
    expect(isFailedMapValuesQuery(query(['mapAnnualPopulation', 'UAT', 2024]), 'UAT')).toBe(true)
    expect(isFailedMapValuesQuery(query(['geoJsonData', 'UAT', '/geojson/uat.json']), 'UAT')).toBe(true)
  })

  it('is never another failed request on the page, one that did not fail, or another view type’s', () => {
    // The active uploaded series' notes, which fail on their own.
    expect(isFailedMapValuesQuery(query(advancedMapDatasetPublicDetailQueryOptions('abc').queryKey), 'UAT')).toBe(false)
    expect(isFailedMapValuesQuery(query(['advanced-map-analytics', 'public', 'abc']), 'UAT')).toBe(false)
    expect(isFailedMapValuesQuery(query(['mapAnnualPopulation', 'UAT', 2024], 'success'), 'UAT')).toBe(false)
    expect(isFailedMapValuesQuery(query(['geoJsonData', 'County', '/geojson/county.json']), 'UAT')).toBe(false)
  })
})
