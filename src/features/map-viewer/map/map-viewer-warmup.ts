import type { QueryClient } from '@tanstack/react-query'
import { geoJsonQueryOptions, type MapViewType } from '@/hooks/useGeoJson'
import { quietImport } from '@/lib/chunk-recovery'
import { onceUntilRejected } from './map-viewer-once'

/**
 * What the public map page's route warms before the page draws (Astra 12), for the view the address asks for: the
 * viewer's own map chunk (never the editor's `InteractiveMap`) for the map view, and the shapes the view reads once the
 * map's type is known. The map draws its units and the counties (their lines and names); the table and the analysis
 * read only the units' names, which come from the units' shapes in the browser, unless the page already holds them
 * (the server's read of the names, for a Table it rendered): then the table and the analysis warm nothing, and a view
 * that still lacks them loads the shapes itself (`useMapViewerUatNames`). Small on purpose: the route tree, which every
 * page evaluates, imports it.
 */

/** The UAT names' query key (`mapViewerUatNamesQueryOptions`), here so the route can read it without their code. */
export function mapViewerUatNamesQueryKey(mapViewType: MapViewType) {
  return ['map-viewer-uat-names', mapViewType] as const
}

export type MapViewerWarmView = 'map' | 'table' | 'analysis'

/** The view the address asks for, read as the page reads it: anything but `table` or `analysis` is the map. */
export function mapViewerWarmViewOf(value: unknown): MapViewerWarmView {
  return value === 'table' || value === 'analysis' ? value : 'map'
}

/** The map's own chunk, as `MapViewerMapLazy` loads it: a failure is quiet (the page's own load reports it). */
export function loadMapViewerMapModule(): Promise<unknown> {
  return quietImport(() => import('./map-viewer-map'))
}

/** WebGL 2, which MapLibre draws with; checked in the browser before anything is built. */
let webGl2Available = false
export function supportsWebGl2(): boolean {
  if (webGl2Available) return true
  try {
    webGl2Available = Boolean(document.createElement('canvas').getContext('webgl2'))
    return webGl2Available
  } catch {
    return false
  }
}

// A warm-up and the mounted viewer share a single load. Drop settled failures so the next mount can retry.
export const loadViewerMapLibre = onceUntilRejected(async () => {
  const [maplibre, prewarm] = await Promise.all([
    import('maplibre-gl'),
    import('@/components/maps/interactive-map-prewarm'),
    import('maplibre-gl/dist/maplibre-gl.css'),
  ])
  prewarm.prewarmInteractiveMap()
  return maplibre
})

/** Direct visits already have the map type in the server HTML. Start after language setup, before React mounts. */
export function warmServerRenderedMap(queryClient: QueryClient): void {
  if (typeof document === 'undefined') return
  const type = document.querySelector<HTMLElement>('[data-map-viewer-type]')?.dataset.mapViewerType
  if (type !== 'UAT' && type !== 'County') return
  void warmMapViewerCode('map')
  warmMapViewerGeometry(queryClient, 'map', type)
  if (supportsWebGl2()) void quietImport(loadViewerMapLibre).catch(() => undefined)
}

/** The shapes a view reads for a map of the given type; none until the type is known. */
export function mapViewerWarmGeometry(view: MapViewerWarmView, mapViewType: MapViewType | undefined): MapViewType[] {
  if (!mapViewType) return []
  if (view !== 'map' || mapViewType === 'County') return [mapViewType]
  return [mapViewType, 'County']
}

/** The map chunk, for the map view only. Settled, never rejected. */
export async function warmMapViewerCode(view: MapViewerWarmView): Promise<void> {
  if (typeof window === 'undefined' || view !== 'map') return
  await Promise.allSettled([loadMapViewerMapModule()])
}

/** The shapes the view reads, once the map's type is known. Not awaited by the route. */
export function warmMapViewerGeometry(queryClient: QueryClient, view: MapViewerWarmView, mapViewType: MapViewType | undefined): void {
  if (typeof window === 'undefined') return
  // The table and the analysis read the shapes for the names only: none when the page holds the names (Astra r2 4).
  if (view !== 'map' && mapViewType && queryClient.getQueryData(mapViewerUatNamesQueryKey(mapViewType)) !== undefined) return
  for (const type of mapViewerWarmGeometry(view, mapViewType)) void queryClient.prefetchQuery(geoJsonQueryOptions(type))
}

/** The map's type from the public read, decoded or as the API sent it; undefined when it is not there. */
export function publicMapViewTypeOf(map: unknown): MapViewType | undefined {
  if (typeof map !== 'object' || map === null) return undefined
  const shape = map as { lastSnapshot?: { config?: { mapViewType?: unknown } }; snapshot?: { state?: { mapViewType?: unknown } } }
  const type = shape.lastSnapshot?.config?.mapViewType ?? shape.snapshot?.state?.mapViewType ?? 'UAT'
  return type === 'County' ? 'County' : type === 'UAT' ? 'UAT' : undefined
}
