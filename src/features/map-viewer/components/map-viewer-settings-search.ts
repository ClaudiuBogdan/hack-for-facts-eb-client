import { DEFAULT_MAP_VIEWER_DISPLAY, type MapViewerDisplay } from '../map/map-viewer-layers'

/**
 * The settings panel's choices in the page address (the app's shareable-state contract): `series` (the key
 * `parseMapViewerOptions` already reads), and `outlines` and `labels`, written only when switched off (their default is
 * on). A choice back to its default removes its key.
 */

export interface MapViewerSettingsState {
  readonly seriesId: string | undefined
  readonly display: MapViewerDisplay
}

// The router parses `?labels=false` to a boolean and `?labels=0` to a number; a hand-written address may carry text.
function readSwitch(value: unknown, fallback: boolean): boolean {
  if (value === true || value === 1 || value === 'true' || value === '1') return true
  if (value === false || value === 0 || value === 'false' || value === '0') return false
  return fallback
}

/** Never throws: a missing or bad value is the default (shown). */
export function parseMapViewerDisplay(search: Readonly<Record<string, unknown>>): MapViewerDisplay {
  return {
    outlines: readSwitch(search.outlines, DEFAULT_MAP_VIEWER_DISPLAY.outlines),
    labels: readSwitch(search.labels, DEFAULT_MAP_VIEWER_DISPLAY.labels),
  }
}

/** The search keys for a state: undefined removes a key from the address. */
export function mapViewerSettingsSearch(state: MapViewerSettingsState): { readonly series: string | undefined; readonly outlines: false | undefined; readonly labels: false | undefined } {
  return {
    series: state.seriesId,
    outlines: state.display.outlines ? undefined : false,
    labels: state.display.labels ? undefined : false,
  }
}
