import { refitFittedView, type FitPadding, type RefitTarget } from './map-viewer-fit'
import { ROMANIA_BOUNDS } from '@/features/landing/lib/budget-map-style'
import type { LngLatBox, StartCamera } from './map-viewer-layers'

/**
 * The map's own zoom buttons (owner, 7 Dec: "add the zoom buttons and zoom reset button to the map"): zoom in, zoom out,
 * and back to the whole country. The buttons are the page's (in the server's HTML, in place); the map, once built,
 * attaches itself to their handle and tells them what it allows.
 *
 * - A zoom by a button is a reader's move: it carries the click as MapLibre's `originalEvent`, so the map's own move
 *   watch marks it and writes where it ends to the address, as a wheel or a pinch does (no second path).
 * - Zoom out stops at the zoom the map can reach: its minimum zoom, or, higher, the zoom where its view fills the max
 *   bounds (MapLibre's constrain lifts any zoom below it back up), so a button is never live but dead.
 * - Reset is the first load's fit (Romania, the frame's padding), and the reader's moves are forgotten, so a later resize
 *   fits it again. It is off while the view already is that fit.
 */

export interface MapViewerZoomState {
  /** The map is built and attached; until then the buttons are inert. */
  readonly ready: boolean
  readonly canZoomIn: boolean
  readonly canZoomOut: boolean
  readonly canReset: boolean
}

export const MAP_VIEWER_ZOOM_IDLE: MapViewerZoomState = { ready: false, canZoomIn: false, canZoomOut: false, canReset: false }

/** What the buttons (and the page) ask of the map. */
export interface MapViewerZoomTarget {
  zoomIn(event: unknown): void
  zoomOut(event: unknown): void
  reset(): void
  /**
   * Ends a move under way now (an inertial glide, an ease): its end is reported as any reader's move ends, at once,
   * so a view switch writes it in its own address change (Astra r2 2), not the map's unmount after it.
   */
  settle(): void
}

/** The buttons' side: the state to draw, and the map's actions once it is attached. */
export interface MapViewerZoomHandle extends MapViewerZoomTarget {
  getState(): MapViewerZoomState
  subscribe(listener: () => void): () => void
  /** The map's side: what it allows now (the same state again notifies no one). */
  publish(state: MapViewerZoomState): void
  /** The map's side: its actions; the returned function detaches them (the map went away) and makes the buttons inert. */
  attach(target: MapViewerZoomTarget): () => void
}

const sameState = (a: MapViewerZoomState, b: MapViewerZoomState) => a.ready === b.ready && a.canZoomIn === b.canZoomIn && a.canZoomOut === b.canZoomOut && a.canReset === b.canReset

export function createMapViewerZoomHandle(): MapViewerZoomHandle {
  let state = MAP_VIEWER_ZOOM_IDLE
  let target: MapViewerZoomTarget | null = null
  const listeners = new Set<() => void>()
  const publish = (next: MapViewerZoomState) => {
    if (sameState(state, next)) return
    state = next
    for (const listener of listeners) listener()
  }
  return {
    getState: () => state,
    subscribe: (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    publish,
    attach: (next) => {
      target = next
      return () => {
        if (target !== next) return
        target = null
        publish(MAP_VIEWER_ZOOM_IDLE)
      }
    },
    zoomIn: (event) => {
      if (state.canZoomIn) target?.zoomIn(event)
    },
    zoomOut: (event) => {
      if (state.canZoomOut) target?.zoomOut(event)
    },
    reset: () => {
      if (state.canReset) target?.reset()
    },
    settle: () => target?.settle(),
  }
}

/** Below this, two zooms are the same (MapLibre's eased zoom lands a hair off the limit). */
const ZOOM_EPSILON = 0.01
const TILE_SIZE = 512

const mercatorX = (lng: number) => (180 + lng) / 360
const mercatorY = (lat: number) => (180 - (180 / Math.PI) * Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360))) / 360

/**
 * The lowest zoom at which a view of `width` × `height` px stays inside `bounds` (MapLibre's mercator constrain: below
 * it, the view would show more than the bounds, and the map zooms back in).
 */
export function mapViewerZoomFloor({ bounds, width, height }: { readonly bounds: LngLatBox; readonly width: number; readonly height: number }): number {
  const [[west, south], [east, north]] = bounds
  const spanX = mercatorX(east) - mercatorX(west)
  const spanY = mercatorY(south) - mercatorY(north)
  if (!(spanX > 0) || !(spanY > 0) || !(width > 0) || !(height > 0)) return -Infinity
  return Math.log2(Math.max(width / spanX, height / spanY) / TILE_SIZE)
}

/** What `mapViewerZoomState` reads of the map: MapLibre's `Map`, or a test's stand-in. */
export interface MapViewerZoomSource {
  getZoom(): number
  getMinZoom(): number
  getMaxZoom(): number
  getMaxBounds(): { getWest(): number; getSouth(): number; getEast(): number; getNorth(): number } | null
  getContainer(): { readonly clientWidth: number; readonly clientHeight: number }
}

/** What the buttons may do on this map now; `atReset`: the view is the whole-country fit, not moved since. */
export function mapViewerZoomState({ map, atReset }: { readonly map: MapViewerZoomSource; readonly atReset: boolean }): MapViewerZoomState {
  const zoom = map.getZoom()
  const box = map.getMaxBounds()
  const { clientWidth, clientHeight } = map.getContainer()
  const floor = box
    ? mapViewerZoomFloor({
        bounds: [
          [box.getWest(), box.getSouth()],
          [box.getEast(), box.getNorth()],
        ],
        width: clientWidth,
        height: clientHeight,
      })
    : -Infinity
  return {
    ready: true,
    canZoomIn: zoom < map.getMaxZoom() - ZOOM_EPSILON,
    canZoomOut: zoom > Math.max(map.getMinZoom(), floor) + ZOOM_EPSILON,
    canReset: !atReset,
  }
}

/** Whether a start camera is the whole country (the reset view), not a saved centre and zoom or a box of UATs. */
export function isWholeCountryCamera(camera: StartCamera): boolean {
  if (camera.kind !== 'bounds') return false
  const [[west, south], [east, north]] = camera.bounds
  const [[w, s], [e, n]] = ROMANIA_BOUNDS
  return west === w && south === s && east === e && north === n
}

/** A zoom by a button: MapLibre's eased zoom (none under reduced motion), carrying the click as the reader's event. */
export function zoomByButton(
  map: { zoomIn(options: undefined, eventData: { originalEvent: unknown }): unknown; zoomOut(options: undefined, eventData: { originalEvent: unknown }): unknown },
  direction: 'in' | 'out',
  event: unknown,
): void {
  // Any truthy event marks the move as the reader's; a keyboard's click may come with none.
  const eventData = { originalEvent: event ?? true }
  if (direction === 'in') map.zoomIn(undefined, eventData)
  else map.zoomOut(undefined, eventData)
}

/** The whole country again, as the first load fits it: a running move is stopped first, then the fit, with no animation. */
export function resetToWholeCountry<Bounds>({
  map,
  padding,
  outer,
}: {
  readonly map: { stop(): unknown } & RefitTarget<LngLatBox, Bounds>
  readonly padding: number | FitPadding
  /** The box the max bounds always hold (the padded Romania box). */
  readonly outer: LngLatBox
}): void {
  map.stop()
  refitFittedView({ map, camera: { kind: 'bounds', bounds: ROMANIA_BOUNDS }, padding, userMoved: false, outer })
}

/** What `connectMapViewerZoom` needs of the map: MapLibre's `Map`, or a test's stand-in. */
export interface MapViewerZoomMap<Bounds> extends MapViewerZoomSource, RefitTarget<LngLatBox, Bounds> {
  on(type: 'move' | 'moveend' | 'resize', listener: () => void): unknown
  off(type: 'move' | 'moveend' | 'resize', listener: () => void): unknown
  zoomIn(options: undefined, eventData: { originalEvent: unknown }): unknown
  zoomOut(options: undefined, eventData: { originalEvent: unknown }): unknown
  stop(): unknown
}

/**
 * Attaches a built map to the zoom buttons: tells them what the map allows (now, after every frame of a move, after
 * every resize), and gives them its zoom and reset. Returns the detach (the map goes away: the buttons are inert again).
 */
export function connectMapViewerZoom<Bounds>({
  map,
  handle,
  isAtReset,
  padding,
  outer,
  afterReset,
}: {
  readonly map: MapViewerZoomMap<Bounds>
  readonly handle: MapViewerZoomHandle
  /** Whether the view is the whole-country fit, not moved since. */
  readonly isAtReset: () => boolean
  /** The frame's padding now (the fit's). */
  readonly padding: () => number | FitPadding
  /** The box the max bounds always hold (the padded Romania box). */
  readonly outer: LngLatBox
  /** The map's own bookkeeping after the reset's fit: the reader's moves forgotten, the fitted start view applied. */
  readonly afterReset: () => void
}): () => void {
  const publish = () => handle.publish(mapViewerZoomState({ map, atReset: isAtReset() }))
  const events = ['move', 'moveend', 'resize'] as const
  for (const type of events) map.on(type, publish)
  const detach = handle.attach({
    zoomIn: (event) => zoomByButton(map, 'in', event),
    zoomOut: (event) => zoomByButton(map, 'out', event),
    reset: () => {
      resetToWholeCountry({ map, padding: padding(), outer })
      afterReset()
      publish()
    },
    settle: () => map.stop(),
  })
  publish()
  return () => {
    for (const type of events) map.off(type, publish)
    detach()
  }
}
