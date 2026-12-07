import { useAdvancedMapAnalyticsPublicMapQuery } from '@/features/advanced-map-analytics/hooks/use-advanced-map-analytics'
import type { MapViewerModel } from '../model/map-viewer-model'
import { DEFAULT_MAP_VIEWER_OPTIONS } from '../model/map-viewer-options'
import { useMapViewerData } from '../model/use-map-viewer-data'
import { resolveViewerBody, type ViewerBody } from './map-viewer-body'

/**
 * The public map's model and what the body may show. `seriesId`: the series the address asks for. The map and the
 * table mount only once the model's state is the map's own (`resolveViewerBody`), so a selection held from the address
 * is never dropped on the state's arrival.
 */
export function useMapViewerPage(publicId: string, seriesId: string | undefined): { readonly model: MapViewerModel; readonly body: ViewerBody } {
  const model = useMapViewerData({ kind: 'public', publicId }, { ...DEFAULT_MAP_VIEWER_OPTIONS, seriesSwitch: false, seriesId })
  // The same cache entry the model reads: the model's state is the map's own only when it is this very object.
  const { data: publicMap } = useAdvancedMapAnalyticsPublicMapQuery(publicId)
  const hasMapState = publicMap !== undefined && model.mapState === publicMap.lastSnapshot.config
  return { model, body: resolveViewerBody({ status: model.status, hasMapState }) }
}
