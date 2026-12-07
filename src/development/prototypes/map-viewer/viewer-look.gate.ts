import type { MapViewerModel } from '@/features/map-viewer/model/map-viewer-model'

/**
 * What the viewer's body shows. The map and the table mount only once the model's map state is the map's own: before
 * that `useMapViewerData` hands out an empty state, whose selection scope key (`selectionScopeKey`) differs from the
 * real one, and the key's change on arrival would drop a selection held from the page address. `status` alone cannot
 * tell: `loading` covers both the public map not fetched yet (empty state) and its values loading (real state).
 *
 * - `place`: the frame at its height, nothing mounted yet.
 * - `viewer`: map or table (a failed read of the values still mounts it; the page says so beside it).
 * - `unavailable`, `error`: the map itself cannot be read.
 */
export type ViewerBody = 'place' | 'viewer' | 'unavailable' | 'error'

export function resolveViewerBody({ status, hasMapState }: { readonly status: MapViewerModel['status']; readonly hasMapState: boolean }): ViewerBody {
  if (status === 'unavailable') return 'unavailable'
  if (!hasMapState) return status === 'error' ? 'error' : 'place'
  return 'viewer'
}
