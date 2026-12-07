import { describe, expect, it } from 'vitest'
import { parseMapViewerOptions } from '../model/map-viewer-options'
import { mapViewerSettingsSearch, parseMapViewerDisplay, type MapViewerSettingsState } from './map-viewer-settings-search'

/** As the router would carry the keys: an undefined one is left out of the address. */
function roundTrip(state: MapViewerSettingsState): MapViewerSettingsState {
  const search = Object.fromEntries(Object.entries(mapViewerSettingsSearch(state)).filter(([, value]) => value !== undefined))
  return { seriesId: parseMapViewerOptions(search).seriesId, display: parseMapViewerDisplay(search) }
}

describe('the settings in the page address', () => {
  it('round-trips the series (through parseMapViewerOptions) and the display switches', () => {
    const states: MapViewerSettingsState[] = [
      { seriesId: 'zones', display: { outlines: false, labels: true } },
      { seriesId: undefined, display: { outlines: true, labels: false } },
      { seriesId: 'expenses', display: { outlines: false, labels: false } },
    ]
    for (const state of states) expect(roundTrip(state)).toEqual(state)
  })

  it('leaves the defaults out of the address', () => {
    expect(mapViewerSettingsSearch({ seriesId: undefined, display: { outlines: true, labels: true } })).toEqual({ series: undefined, outlines: undefined, labels: undefined })
  })

  it('reads a hand-written or router-parsed switch, and a bad value as shown', () => {
    expect(parseMapViewerDisplay({ outlines: 0, labels: 'false' })).toEqual({ outlines: false, labels: false })
    expect(parseMapViewerDisplay({ outlines: 'nu', labels: 1 })).toEqual({ outlines: true, labels: true })
    expect(parseMapViewerDisplay({})).toEqual({ outlines: true, labels: true })
  })
})
