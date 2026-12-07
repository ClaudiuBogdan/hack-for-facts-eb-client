import { parseSearchParamJson } from '@/lib/router-search'
import type { MapViewerStartView, MapViewerTarget } from '../map/map-viewer-layers'
import { mapViewerSettingsSearch, parseMapViewerDisplay, type MapViewerSettingsState } from '../components/map-viewer-settings-search'
import { parseMapViewerOptions } from '../model/map-viewer-options'

/**
 * The public page's state in its address (the app's shareable-state contract). Every reader of a value here never
 * throws: a missing or bad value is the default.
 *
 * - `view`: `table` or `analysis`; anything else is the map. (The embed's `view` reads only `map` and `table`:
 *   `parseMapViewerOptions`, a separate contract.)
 * - `series`, `outlines`, `labels`: the settings panel's choices (`mapViewerSettingsSearch`).
 * - `selectedSiruta`: the selected UAT, the key today's page wrote, so links shared from it still select.
 *   `selectedGroup`: the selected group (new: today's page had no group selection, so no older key to read).
 * - `mapCenter` (`[lat, lng]`) and `mapZoom`: the map's view, as today's page kept it in its address: a link shared from
 *   either page opens on the same view (the first fit is skipped, the bounds kept). Each is read alone, as today's page
 *   did; the page fills a missing one from the map's saved view. Written after the reader moves the map (rounded, 300
 *   ms after the last move), never for the page's own fits; both dropped by the zoom buttons' reset to the whole country.
 *
 * A write returns the previous search with only its own keys changed, every other key kept; a default removes its
 * key (`undefined`).
 */

export type MapViewerPageView = 'map' | 'table' | 'analysis'

export const SELECTED_SIRUTA_KEY = 'selectedSiruta'
export const SELECTED_GROUP_KEY = 'selectedGroup'

export interface MapViewerPageSearchState {
  readonly view: MapViewerPageView
  readonly settings: MapViewerSettingsState
  readonly selected: MapViewerTarget | null
  /** Today's `mapCenter` / `mapZoom`, each when valid (the ranges today's page accepted). */
  readonly viewport: { readonly center?: [number, number]; readonly zoom?: number }
}

type Search = Readonly<Record<string, unknown>>

/** A code from the address: the router reads `selectedSiruta=179132` as a number. */
function readCode(value: unknown): string | undefined {
  const text = typeof value === 'string' ? value.trim() : typeof value === 'number' && Number.isFinite(value) ? String(value) : ''
  return text.length > 0 ? text : undefined
}

/** `mapCenter`: `[lat, lng]`, as the router parsed it or as JSON text; latitude within ±90, longitude within ±180. */
function readCenter(value: unknown): [number, number] | undefined {
  const parsed = parseSearchParamJson(value)
  if (!Array.isArray(parsed) || parsed.length !== 2) return undefined
  const [lat, lng] = parsed as unknown[]
  if (typeof lat !== 'number' || typeof lng !== 'number' || !Number.isFinite(lat) || !Number.isFinite(lng)) return undefined
  return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? [lat, lng] : undefined
}

/** `mapZoom`: 1 to 20, as today's page read it. */
function readZoom(value: unknown): number | undefined {
  const parsed = parseSearchParamJson(value)
  return typeof parsed === 'number' && Number.isFinite(parsed) && parsed >= 1 && parsed <= 20 ? parsed : undefined
}

/**
 * The start view from today's `mapCenter` / `mapZoom`, a missing one taken from the map's saved view; none when the
 * address has neither (the map is fitted to Romania) or the pair cannot be completed.
 */
export function mapViewerStartViewOf(
  viewport: MapViewerPageSearchState['viewport'],
  saved: { readonly mapCenter?: readonly [number, number]; readonly mapZoom?: number },
): MapViewerStartView | undefined {
  if (viewport.center === undefined && viewport.zoom === undefined) return undefined
  const center = viewport.center ?? saved.mapCenter
  const zoom = viewport.zoom ?? saved.mapZoom
  return center && zoom !== undefined ? { center: [center[0], center[1]], zoom } : undefined
}

export function parseMapViewerPageView(value: unknown): MapViewerPageView {
  return value === 'table' || value === 'analysis' ? value : 'map'
}

export function parseMapViewerPageSearch(search: Search): MapViewerPageSearchState {
  const siruta = readCode(search[SELECTED_SIRUTA_KEY])
  const groupId = readCode(search[SELECTED_GROUP_KEY])
  let selected: MapViewerTarget | null = null
  if (siruta) selected = { kind: 'uat', siruta }
  else if (groupId) selected = { kind: 'group', groupId }
  return {
    view: parseMapViewerPageView(search.view),
    settings: { seriesId: parseMapViewerOptions(search).seriesId, display: parseMapViewerDisplay(search) },
    selected,
    viewport: { center: readCenter(search.mapCenter), zoom: readZoom(search.mapZoom) },
  }
}

const roundTo = (value: number, digits: number): number => Number(value.toFixed(digits))

/** The search with the map's view the reader moved to: the centre `[lat, lng]` to 4 decimals (about 10 m), the zoom to 2. */
export function withMapViewerPageViewport(previous: Search, viewport: { readonly center: readonly [number, number]; readonly zoom: number }): Record<string, unknown> {
  return { ...previous, mapCenter: [roundTo(viewport.center[0], 4), roundTo(viewport.center[1], 4)], mapZoom: roundTo(viewport.zoom, 2) }
}

/** The search without the map's view (the zoom buttons' reset to the whole country): the page fits Romania again. */
export function withoutMapViewerPageViewport(previous: Search): Record<string, unknown> {
  return { ...previous, mapCenter: undefined, mapZoom: undefined }
}

/** The delay between the reader's last move and the address write. */
export const MAP_VIEWER_VIEWPORT_WRITE_DELAY_MS = 300

/**
 * The map's view written to the address once the reader stops moving it: the last view, 300 ms after the last move.
 * `take` hands a pending view over (the view switch writes it with the view, in one address change); `peek` reads it
 * without taking it (the copied link holds it); `flush` writes it now; `cancel` drops it. `close` drops it and every
 * later one, until `open`: the page has gone away, and a late write (a move cut short by the page's unmount, reported
 * after it) would navigate the page that came after it (Astra r2 2).
 */
export function createMapViewerViewportWriter<T>(write: (viewport: T) => void, delay = MAP_VIEWER_VIEWPORT_WRITE_DELAY_MS) {
  let pending: { readonly viewport: T } | undefined
  let timer: ReturnType<typeof setTimeout> | undefined
  let closed = false
  const cancel = () => {
    clearTimeout(timer)
    timer = undefined
    pending = undefined
  }
  const take = (): T | undefined => {
    const due = pending
    cancel()
    return due?.viewport
  }
  const flush = () => {
    const due = take()
    if (due !== undefined) write(due)
  }
  const schedule = (viewport: T) => {
    if (closed) return
    clearTimeout(timer)
    pending = { viewport }
    timer = setTimeout(flush, delay)
  }
  const peek = (): T | undefined => pending?.viewport
  const close = () => {
    closed = true
    cancel()
  }
  const open = () => {
    closed = false
  }
  return { schedule, take, peek, flush, cancel, close, open }
}

/** The search with a new view: the map's is the default, so its key goes. */
export function withMapViewerPageView(previous: Search, view: MapViewerPageView): Record<string, unknown> {
  return { ...previous, view: view === 'map' ? undefined : view }
}

export function withMapViewerPageSettings(previous: Search, settings: MapViewerSettingsState): Record<string, unknown> {
  return { ...previous, ...mapViewerSettingsSearch(settings) }
}

export function withMapViewerPageSelection(previous: Search, selected: MapViewerTarget | null): Record<string, unknown> {
  return {
    ...previous,
    [SELECTED_SIRUTA_KEY]: selected?.kind === 'uat' ? selected.siruta : undefined,
    [SELECTED_GROUP_KEY]: selected?.kind === 'group' ? selected.groupId : undefined,
  }
}
