import { lazy, Suspense } from 'react'
import { quietImport } from '@/lib/chunk-recovery'
import { cn } from '@/lib/utils'
import { mapFrameSize } from './map-viewer-layers'
import type { MapViewerMapProps } from './map-viewer-map'

/**
 * The viewer map with its code split off: until the chunk is in, its place at the map's size, so nothing moves. MapLibre
 * itself loads later still, inside the map's effect. A chunk that fails to load throws to the nearest error boundary
 * (as on `/map`), never reloads the page.
 */

const MapViewerMapChunk = lazy(() => quietImport(() => import('./map-viewer-map')).then((module) => ({ default: module.MapViewerMap })))

export function MapViewerMapPlace({ height, fitWidth, fill }: Readonly<{ height: number; fitWidth?: boolean; fill?: boolean }>) {
  const size = mapFrameSize({ height, fitWidth, fill })
  return <div className={cn('relative w-full overflow-hidden bg-muted/20', size.className)} style={size.style} aria-hidden="true" />
}

export function MapViewerMapLazy(props: Readonly<MapViewerMapProps>) {
  return (
    <Suspense fallback={<MapViewerMapPlace height={props.height} fitWidth={props.fitWidth} fill={props.fill} />}>
      <MapViewerMapChunk {...props} />
    </Suspense>
  )
}
