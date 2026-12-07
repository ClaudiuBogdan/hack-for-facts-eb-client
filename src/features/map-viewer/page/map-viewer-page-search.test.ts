import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  createMapViewerViewportWriter,
  mapViewerStartViewOf,
  parseMapViewerPageSearch,
  withMapViewerPageSelection,
  withMapViewerPageSettings,
  withMapViewerPageView,
  withMapViewerPageViewport,
  withoutMapViewerPageViewport,
} from './map-viewer-page-search'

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

describe("the map's view in the address (Astra 8)", () => {
  afterEach(() => vi.useRealTimers())

  it('writes mapCenter as [lat, lng] to 4 decimals and mapZoom to 2, keeping every other key', () => {
    const next = withMapViewerPageViewport({ view: 'table', series: 'expenses', selectedSiruta: '155243' }, { center: [45.748912345, 21.227187654], zoom: 8.456789 })
    expect(next).toEqual({ view: 'table', series: 'expenses', selectedSiruta: '155243', mapCenter: [45.7489, 21.2272], mapZoom: 8.46 })
    // Read back, it is the same view: the camera comes back after Table and Map.
    expect(mapViewerStartViewOf(parseMapViewerPageSearch(next).viewport, {})).toEqual({ center: [45.7489, 21.2272], zoom: 8.46 })
  })

  it('drops both mapCenter and mapZoom for the zoom buttons’ reset, keeping every other key; read back, Romania is fitted', () => {
    const next = withoutMapViewerPageViewport({ view: 'map', series: 'expenses', selectedSiruta: '155243', mapCenter: [45.75, 21.23], mapZoom: 9, lang: 'en' })
    expect(next).toEqual({ view: 'map', series: 'expenses', selectedSiruta: '155243', mapCenter: undefined, mapZoom: undefined, lang: 'en' })
    expect(mapViewerStartViewOf(parseMapViewerPageSearch(next).viewport, { mapCenter: [44, 26], mapZoom: 7 })).toBeUndefined()
  })

  it('writes nothing once closed (the page went away), not even a move reported after it, until opened again (Astra r2 2)', () => {
    vi.useFakeTimers()
    const write = vi.fn()
    const writer = createMapViewerViewportWriter<number>(write)
    writer.schedule(1)
    expect(writer.peek()).toBe(1)
    writer.close()
    writer.schedule(2)
    vi.advanceTimersByTime(1000)
    expect(write).not.toHaveBeenCalled()
    expect(writer.peek()).toBeUndefined()
    writer.open()
    writer.schedule(3)
    vi.advanceTimersByTime(300)
    expect(write).toHaveBeenCalledWith(3)
  })

  it('writes once, 300 ms after the last move, the last view; a pending write can be flushed or dropped', () => {
    vi.useFakeTimers()
    const write = vi.fn()
    const writer = createMapViewerViewportWriter(write)
    writer.schedule({ center: [45, 21], zoom: 7 })
    vi.advanceTimersByTime(200)
    writer.schedule({ center: [46, 22], zoom: 8 })
    vi.advanceTimersByTime(299)
    expect(write).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(write).toHaveBeenCalledTimes(1)
    expect(write).toHaveBeenLastCalledWith({ center: [46, 22], zoom: 8 })
    writer.schedule({ center: [47, 23], zoom: 9 })
    writer.flush()
    expect(write).toHaveBeenCalledTimes(2)
    vi.advanceTimersByTime(300)
    expect(write).toHaveBeenCalledTimes(2)
    writer.schedule({ center: [48, 24], zoom: 10 })
    writer.cancel()
    vi.advanceTimersByTime(300)
    expect(write).toHaveBeenCalledTimes(2)
    // Taken: handed over, never written by the writer itself.
    writer.schedule({ center: [49, 25], zoom: 11 })
    expect(writer.take()).toEqual({ center: [49, 25], zoom: 11 })
    expect(writer.take()).toBeUndefined()
    vi.advanceTimersByTime(300)
    expect(write).toHaveBeenCalledTimes(2)
  })
})
