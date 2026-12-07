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
 * - `mapCenter` (`[lat, lng]`) and `mapZoom`: the view today's page kept in its address. Read, never written: a link
 *   shared from today's page opens on the same view (the first fit is skipped, the bounds kept). Each is read alone, as
 *   today's page did; the page fills a missing one from the map's saved view.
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
