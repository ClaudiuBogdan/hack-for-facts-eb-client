import { describe, expect, it } from 'vitest'
import { mapViewerStartViewOf, parseMapViewerPageSearch, withMapViewerPageSelection, withMapViewerPageSettings, withMapViewerPageView } from './map-viewer-page-search'

describe('parseMapViewerPageSearch', () => {
  it('reads an empty address as the map, the saved series, everything drawn and nothing selected', () => {
    expect(parseMapViewerPageSearch({})).toEqual({
      view: 'map',
      settings: { seriesId: undefined, display: { outlines: true, labels: true } },
      selected: null,
      viewport: { center: undefined, zoom: undefined },
    })
  })

  it('reads the three views, and any other value as the map, never throwing', () => {
    expect(parseMapViewerPageSearch({ view: 'table' }).view).toBe('table')
    expect(parseMapViewerPageSearch({ view: 'analysis' }).view).toBe('analysis')
    for (const view of ['analytics', 'TABLE', 3, null, ['table'], { view: 'table' }]) expect(parseMapViewerPageSearch({ view }).view).toBe('map')
  })

  it('keeps today’s selectedSiruta, as text or as the number the router makes of it', () => {
    expect(parseMapViewerPageSearch({ selectedSiruta: '179132' }).selected).toEqual({ kind: 'uat', siruta: '179132' })
    expect(parseMapViewerPageSearch({ selectedSiruta: 179132 }).selected).toEqual({ kind: 'uat', siruta: '179132' })
    expect(parseMapViewerPageSearch({ selectedGroup: 'g-a' }).selected).toEqual({ kind: 'group', groupId: 'g-a' })
    // A UAT wins over a group; an empty or unreadable value selects nothing.
    expect(parseMapViewerPageSearch({ selectedSiruta: '1001', selectedGroup: 'g-a' }).selected).toEqual({ kind: 'uat', siruta: '1001' })
    for (const selectedSiruta of ['', '  ', true, {}, Number.NaN]) expect(parseMapViewerPageSearch({ selectedSiruta }).selected).toBeNull()
  })

  it('reads the settings with their defaults for bad values', () => {
    expect(parseMapViewerPageSearch({ series: 'expenses', outlines: false, labels: 'nope' }).settings).toEqual({ seriesId: 'expenses', display: { outlines: false, labels: true } })
  })
})

describe('the page’s search writers', () => {
  const previous = { lang: 'en', mapZoom: 9, series: 'expenses' }

  it('write their own keys only, and drop a default', () => {
    expect(withMapViewerPageView(previous, 'analysis')).toEqual({ ...previous, view: 'analysis' })
    expect(withMapViewerPageView({ ...previous, view: 'table' }, 'map')).toEqual({ ...previous, view: undefined })
    expect(withMapViewerPageSelection(previous, { kind: 'uat', siruta: '1001' })).toEqual({ ...previous, selectedSiruta: '1001', selectedGroup: undefined })
    expect(withMapViewerPageSelection({ ...previous, selectedSiruta: '1001' }, { kind: 'group', groupId: 'g-a' })).toEqual({
      ...previous,
      selectedSiruta: undefined,
      selectedGroup: 'g-a',
    })
    expect(withMapViewerPageSelection({ ...previous, selectedSiruta: '1001' }, null)).toEqual({ ...previous, selectedSiruta: undefined, selectedGroup: undefined })
    expect(withMapViewerPageSettings(previous, { seriesId: 'other', display: { outlines: true, labels: false } })).toEqual({
      ...previous,
      series: 'other',
      outlines: undefined,
      labels: false,
    })
  })
})

describe('today’s mapCenter and mapZoom', () => {
  it('are read as the router parses them, or as JSON text, within the ranges today’s page accepted', () => {
    expect(parseMapViewerPageSearch({ mapCenter: [45.75, 21.23], mapZoom: 9 }).viewport).toEqual({ center: [45.75, 21.23], zoom: 9 })
    expect(parseMapViewerPageSearch({ mapCenter: '[45.75,21.23]', mapZoom: '9.5' }).viewport).toEqual({ center: [45.75, 21.23], zoom: 9.5 })
    expect(parseMapViewerPageSearch({ mapCenter: '%5B45.75%2C21.23%5D' }).viewport.center).toEqual([45.75, 21.23])
    for (const mapCenter of [[91, 21], [45, 181], [45], ['45', '21'], 'abc', { lat: 45 }, null]) expect(parseMapViewerPageSearch({ mapCenter }).viewport.center).toBeUndefined()
    for (const mapZoom of [0.5, 21, 'x', Number.NaN, [9]]) expect(parseMapViewerPageSearch({ mapZoom }).viewport.zoom).toBeUndefined()
  })

  it('give the map its first view, a missing one taken from the saved view; neither, and Romania is fitted', () => {
    const saved = { mapCenter: [46, 25] as [number, number], mapZoom: 7 }
    expect(mapViewerStartViewOf({ center: [45.75, 21.23], zoom: 9 }, saved)).toEqual({ center: [45.75, 21.23], zoom: 9 })
    expect(mapViewerStartViewOf({ zoom: 9 }, saved)).toEqual({ center: [46, 25], zoom: 9 })
    expect(mapViewerStartViewOf({ center: [45.75, 21.23] }, saved)).toEqual({ center: [45.75, 21.23], zoom: 7 })
    expect(mapViewerStartViewOf({ zoom: 9 }, {})).toBeUndefined()
    expect(mapViewerStartViewOf({}, saved)).toBeUndefined()
  })

  it('stay in the address untouched by the page’s own writes', () => {
    const previous = { mapCenter: [45.75, 21.23], mapZoom: 9 }
    expect(withMapViewerPageView(previous, 'table')).toMatchObject(previous)
    expect(withMapViewerPageSelection(previous, { kind: 'uat', siruta: '1001' })).toMatchObject(previous)
  })
})
