import { lazy, Suspense } from 'react'
import { quietImport } from '@/lib/chunk-recovery'
import type { MapViewerMapProps } from './map-viewer-map'

/**
 * The viewer map with its code split off: until the chunk is in, its place at `height`, so nothing moves. MapLibre
 * itself loads later still, inside the map's effect. A chunk that fails to load throws to the nearest error boundary
 * (as on `/map`), never reloads the page.
 */

const MapViewerMapChunk = lazy(() => quietImport(() => import('./map-viewer-map')).then((module) => ({ default: module.MapViewerMap })))

export function MapViewerMapPlace({ height }: Readonly<{ height: number }>) {
  return <div className="relative w-full overflow-hidden bg-muted/20" style={{ height }} aria-hidden="true" />
}

export function MapViewerMapLazy(props: Readonly<MapViewerMapProps>) {
  return (
    <Suspense fallback={<MapViewerMapPlace height={props.height} />}>
      <MapViewerMapChunk {...props} />
    </Suspense>
  )
}
