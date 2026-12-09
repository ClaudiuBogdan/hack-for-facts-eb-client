import { parseSearchParamJson } from '@/lib/router-search'
import { parseUnusualK } from '@/features/map-analysis/components/unusual-k'
import type { ValueScale } from '@/features/map-analysis/stats/stats'
import { shouldDropSelection, type MapViewerStartView, type MapViewerTarget, type SelectionScope } from '../map/map-viewer-layers'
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
 * - The Analysis report's own choices: `aVs` (the „față de” series), `aScale` (`lin` or `log`) and `aK` (the unusual
 *   rule's k, 1 to 6 in steps of 0.5; any other number is dropped, so the k applied is the one in the link). The report's
 *   series is `series`, the map's and the table's: one series for the three views.
 *
 * A write returns the previous search with only its own keys changed, every other key kept; a default removes its
 * key (`undefined`). The route has no `validateSearch` (a changed search would be a redirect): a bad value stays in the
 * address and reads as the default.
 */

export type MapViewerPageView = 'map' | 'table' | 'analysis'

export const SELECTED_SIRUTA_KEY = 'selectedSiruta'
export const SELECTED_GROUP_KEY = 'selectedGroup'
export const ANALYSIS_VERSUS_KEY = 'aVs'
export const ANALYSIS_SCALE_KEY = 'aScale'
export const ANALYSIS_K_KEY = 'aK'

/** The Analysis report's choices kept in the address; absent: the author's default, else the report's own. */
export interface MapViewerPageAnalysisState {
  readonly versusId?: string
  readonly scale?: ValueScale
  readonly k?: number
}

export interface MapViewerPageSearchState {
  readonly view: MapViewerPageView
  readonly settings: MapViewerSettingsState
  readonly selected: MapViewerTarget | null
  /** Today's `mapCenter` / `mapZoom`, each when valid (the ranges today's page accepted). */
  readonly viewport: { readonly center?: [number, number]; readonly zoom?: number }
  readonly analysis: MapViewerPageAnalysisState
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

/** `aScale`: `lin` or `log`. */
function readScale(value: unknown): ValueScale | undefined {
  if (value === 'log') return 'log'
  return value === 'lin' ? 'linear' : undefined
}

/** `aK`: a number from 1 to 6 in steps of 0.5 (the router reads `aK=2.5` as a number; a quoted one is text). */
function readK(value: unknown): number | undefined {
  if (typeof value !== 'number' && typeof value !== 'string') return undefined
  if (typeof value === 'number' && !Number.isFinite(value)) return undefined
  return parseUnusualK(String(value))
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
    analysis: { versusId: readCode(search[ANALYSIS_VERSUS_KEY]), scale: readScale(search[ANALYSIS_SCALE_KEY]), k: readK(search[ANALYSIS_K_KEY]) },
  }
}

/** The search with the Analysis report's choices: all three keys written, an absent choice removing its key. */
export function withMapViewerPageAnalysis(previous: Search, analysis: MapViewerPageAnalysisState): Record<string, unknown> {
  return {
    ...previous,
    [ANALYSIS_VERSUS_KEY]: analysis.versusId,
    [ANALYSIS_SCALE_KEY]: analysis.scale === undefined ? undefined : analysis.scale === 'log' ? 'log' : 'lin',
    [ANALYSIS_K_KEY]: analysis.k,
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

/**
 * The search with the series every view shows (`series`). A scale chosen for the series shown (`aScale`) is dropped
 * when another series takes its place: one series, one scale.
 */
export function withMapViewerPageSeries(previous: Search, seriesId: string, shownSeriesId: string | undefined): Record<string, unknown> {
  return {
    ...previous,
    series: seriesId,
    [ANALYSIS_SCALE_KEY]: seriesId === shownSeriesId ? previous[ANALYSIS_SCALE_KEY] : undefined,
  }
}

/** A selection as one comparable value: `uat:<code>`, `group:<id>`, or null. */
export function selectionKeyOf(selected: MapViewerTarget | null | undefined): string | null {
  if (!selected) return null
  return selected.kind === 'uat' ? `uat:${selected.siruta}` : `group:${selected.groupId}`
}

/** A selection the page placed itself with a series („Show on map”): the series and `selectionKeyOf` the selection. */
export interface MapViewerSelectionPlacement {
  readonly seriesId: string
  readonly selection: string
}

/** The scope a page's selection was made in (`selectionScopeKey`, whether the values were in) and the selection itself. */
export interface MapViewerPageSelectionScope extends SelectionScope {
  readonly selection: string | null
  /** The values have been in at least once since the page opened. */
  readonly seenReady: boolean
}

/**
 * Whether the page drops its selection on a change of its scope (the map's rule, `shouldDropSelection`), and the scope
 * it keeps for the next change. Two cases the map's rule does not know:
 *
 * - A selection placed in the same address change as its new scope belongs to that scope: one navigation of „Show on
 *   map” sets the series and the place. The page says so (`placedByPage`), as the selection may be the one it already
 *   had; a selection that changes with the scope is taken as placed too. The next change of scope drops it as usual.
 * - Until the values are first in, the scope is not the reader's yet (the Analysis view settles its series only then):
 *   a selection from the address waits. Once they have been in, the map's rule applies, loading or not.
 */
export function settleMapViewerPageSelection(
  previous: MapViewerPageSelectionScope,
  next: Omit<MapViewerPageSelectionScope, 'seenReady'>,
  placedByPage = false,
): { readonly drop: boolean; readonly scope: MapViewerPageSelectionScope } {
  const scope = { key: next.key, ready: next.ready, selection: next.selection, seenReady: previous.seenReady || next.ready }
  const placed = next.selection !== null && next.key !== previous.key && (placedByPage || next.selection !== previous.selection)
  if (placed || !previous.seenReady) return { drop: false, scope }
  return { drop: shouldDropSelection({ previous, next }), scope }
}

export function withMapViewerPageSelection(previous: Search, selected: MapViewerTarget | null): Record<string, unknown> {
  return {
    ...previous,
    [SELECTED_SIRUTA_KEY]: selected?.kind === 'uat' ? selected.siruta : undefined,
    [SELECTED_GROUP_KEY]: selected?.kind === 'group' ? selected.groupId : undefined,
  }
}
