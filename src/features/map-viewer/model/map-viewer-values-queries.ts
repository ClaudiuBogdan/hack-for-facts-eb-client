import type { Query } from '@tanstack/react-query'
import type { MapViewType } from '@/hooks/useGeoJson'

/**
 * The queries behind a map's values, whose failure is the model's `error` (`useAdvancedMapAnalyticsSeriesData`): the
 * series data, the annual population, and the shapes the population is spread over, for the map's view type. „Try
 * again" refetches these when they failed, never another failed request on the page (an uploaded series' notes, which
 * fail on their own, Astra r2 8).
 */
const VALUE_QUERY_ROOTS = new Set(['advanced-map-analytics-series-data', 'mapAnnualPopulation', 'geoJsonData'])

export function isFailedMapValuesQuery(query: Pick<Query, 'queryKey' | 'state'>, mapViewType: MapViewType): boolean {
  const [root, granularity] = query.queryKey
  return query.state.status === 'error' && typeof root === 'string' && VALUE_QUERY_ROOTS.has(root) && granularity === mapViewType
}
