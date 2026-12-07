import { describe, expect, it, vi } from 'vitest'
import { ROMANIA_BOUNDS } from '@/features/landing/lib/budget-map-style'
import { PADDED_ROMANIA_BOUNDS, resolveStartCamera, type LngLatBox } from './map-viewer-layers'
import {
  MAP_VIEWER_ZOOM_IDLE,
  connectMapViewerZoom,
  createMapViewerZoomHandle,
  isWholeCountryCamera,
  mapViewerZoomFloor,
  mapViewerZoomState,
  type MapViewerZoomMap,
} from './map-viewer-zoom'

type Box = { getWest(): number; getSouth(): number; getEast(): number; getNorth(): number }
const boxOf = ([[west, south], [east, north]]: LngLatBox): Box => ({ getWest: () => west, getSouth: () => south, getEast: () => east, getNorth: () => north })

/** A MapLibre stand-in: its zoom, limits, max bounds and size, its events, and what was asked of it. */
function fakeMap({ zoom = 6, minZoom = 4.5, maxZoom = 11, maxBounds = null as LngLatBox | null, width = 1200, height = 800 } = {}) {
  const listeners = new Map<string, Set<() => void>>()
  const state = { zoom, maxBounds }
  const map = {
    getZoom: () => state.zoom,
    getMinZoom: () => minZoom,
    getMaxZoom: () => maxZoom,
    getMaxBounds: () => (state.maxBounds ? boxOf(state.maxBounds) : null),
    getContainer: () => ({ clientWidth: width, clientHeight: height }),
    on: vi.fn((type: string, listener: () => void) => {
      if (!listeners.has(type)) listeners.set(type, new Set())
      listeners.get(type)?.add(listener)
    }),
    off: vi.fn((type: string, listener: () => void) => listeners.get(type)?.delete(listener)),
    zoomIn: vi.fn(),
    zoomOut: vi.fn(),
    stop: vi.fn(),
    setMaxBounds: vi.fn(),
    fitBounds: vi.fn(),
    getBounds: () => ({ extend: () => 'extended' }),
  } satisfies MapViewerZoomMap<string>
  const fire = (type: string) => listeners.get(type)?.forEach((listener) => listener())
  return { map, state, fire, listeners }
}

describe('createMapViewerZoomHandle', () => {
  it('starts inert, and is inert again once the map detaches', () => {
    const handle = createMapViewerZoomHandle()
    expect(handle.getState()).toEqual(MAP_VIEWER_ZOOM_IDLE)
    const detach = handle.attach({ zoomIn: vi.fn(), zoomOut: vi.fn(), reset: vi.fn(), settle: vi.fn() })
    handle.publish({ ready: true, canZoomIn: true, canZoomOut: true, canReset: true })
    detach()
    expect(handle.getState()).toEqual(MAP_VIEWER_ZOOM_IDLE)
  })

  it('notifies only on a change of state', () => {
    const handle = createMapViewerZoomHandle()
    const listener = vi.fn()
    handle.subscribe(listener)
    handle.publish({ ready: true, canZoomIn: true, canZoomOut: false, canReset: false })
    handle.publish({ ready: true, canZoomIn: true, canZoomOut: false, canReset: false })
    expect(listener).toHaveBeenCalledTimes(1)
  })

  it('passes an action to the map only while the map allows it', () => {
    const handle = createMapViewerZoomHandle()
    const target = { zoomIn: vi.fn(), zoomOut: vi.fn(), reset: vi.fn(), settle: vi.fn() }
    handle.attach(target)
    handle.publish({ ready: true, canZoomIn: false, canZoomOut: true, canReset: false })
    handle.zoomIn('click')
    handle.zoomOut('click')
    handle.reset()
    expect(target.zoomIn).not.toHaveBeenCalled()
    expect(target.zoomOut).toHaveBeenCalledWith('click')
    expect(target.reset).not.toHaveBeenCalled()
  })
})

describe('mapViewerZoomFloor', () => {
  it('is the zoom where the view fills the bounds on its tighter side', () => {
    // A box one world wide at zoom 0 is 512 px: a 1024 px view fills it at zoom 1.
    expect(
      mapViewerZoomFloor({
        bounds: [
          [-180, -60],
          [180, 60],
        ],
        width: 1024,
        height: 10,
      }),
    ).toBeCloseTo(1, 6)
  })

  it('has no floor without a size or with an empty box', () => {
    expect(mapViewerZoomFloor({ bounds: ROMANIA_BOUNDS, width: 0, height: 800 })).toBe(-Infinity)
    expect(
      mapViewerZoomFloor({
        bounds: [
          [25, 45],
          [25, 46],
        ],
        width: 1200,
        height: 800,
      }),
    ).toBe(-Infinity)
  })
})

describe('mapViewerZoomState', () => {
  it('turns zoom in off at the map’s max zoom and zoom out off at its min zoom', () => {
    expect(mapViewerZoomState({ map: fakeMap({ zoom: 11 }).map, atReset: false })).toMatchObject({ ready: true, canZoomIn: false, canZoomOut: true })
    expect(mapViewerZoomState({ map: fakeMap({ zoom: 4.5 }).map, atReset: false })).toMatchObject({ ready: true, canZoomIn: true, canZoomOut: false })
    expect(mapViewerZoomState({ map: fakeMap({ zoom: 7 }).map, atReset: false })).toMatchObject({ canZoomIn: true, canZoomOut: true })
  })

  it('turns zoom out off where the view already fills the max bounds (the map would zoom back in)', () => {
    const { map } = fakeMap({ maxBounds: PADDED_ROMANIA_BOUNDS })
    const floor = mapViewerZoomFloor({ bounds: PADDED_ROMANIA_BOUNDS, width: 1200, height: 800 })
    expect(floor).toBeGreaterThan(4.5)
    map.getZoom = () => floor
    expect(mapViewerZoomState({ map, atReset: false }).canZoomOut).toBe(false)
    map.getZoom = () => floor + 0.5
    expect(mapViewerZoomState({ map, atReset: false }).canZoomOut).toBe(true)
  })

  it('turns reset off at the whole-country fit only', () => {
    expect(mapViewerZoomState({ map: fakeMap().map, atReset: true }).canReset).toBe(false)
    expect(mapViewerZoomState({ map: fakeMap().map, atReset: false }).canReset).toBe(true)
  })
})

describe('isWholeCountryCamera', () => {
  it('is the fitted Romania only: not an address’s centre and zoom, not a box of UATs', () => {
    expect(isWholeCountryCamera(resolveStartCamera(undefined, []))).toBe(true)
    // A link that opens on a saved view: the reader has not moved, but this is not the reset view.
    expect(isWholeCountryCamera(resolveStartCamera({ center: [46, 25], zoom: 8 }, []))).toBe(false)
    expect(
      isWholeCountryCamera({
        kind: 'bounds',
        bounds: [
          [23, 46],
          [24, 47],
        ],
      }),
    ).toBe(false)
  })
})

describe('connectMapViewerZoom', () => {
  function connect(options: Parameters<typeof fakeMap>[0] = {}, atReset = true) {
    const fake = fakeMap(options)
    const handle = createMapViewerZoomHandle()
    const view = { atReset }
    const afterReset = vi.fn(() => {
      view.atReset = true
    })
    const padding = { top: 24, right: 24, bottom: 24, left: 24 }
    const detach = connectMapViewerZoom({ map: fake.map, handle, isAtReset: () => view.atReset, padding: () => padding, outer: PADDED_ROMANIA_BOUNDS, afterReset })
    return { ...fake, handle, view, afterReset, padding, detach }
  }

  it('makes the buttons live once attached: reset off right after the first fit', () => {
    const { handle } = connect()
    expect(handle.getState()).toEqual({ ready: true, canZoomIn: true, canZoomOut: true, canReset: false })
  })

  it('zooms with the click as the reader’s event, so the move watch writes it to the address as a wheel’s zoom', () => {
    const { handle, map } = connect()
    handle.zoomIn('the click')
    handle.zoomOut('the click')
    expect(map.zoomIn).toHaveBeenCalledWith(undefined, { originalEvent: 'the click' })
    expect(map.zoomOut).toHaveBeenCalledWith(undefined, { originalEvent: 'the click' })
  })

  it('turns reset on after the reader moves, and the zoom buttons off at the limits, on every frame of a move', () => {
    const { handle, view, state, fire } = connect()
    view.atReset = false
    state.zoom = 11
    fire('move')
    expect(handle.getState()).toMatchObject({ canReset: true, canZoomIn: false, canZoomOut: true })
  })

  it('resets to the first load’s fit: stops a running move, fits Romania with the frame’s padding, then forgets the moves', () => {
    const { handle, map, view, afterReset, padding } = connect({}, false)
    expect(handle.getState().canReset).toBe(true)
    handle.reset()
    expect(map.stop).toHaveBeenCalled()
    expect(map.fitBounds).toHaveBeenCalledWith(ROMANIA_BOUNDS, { padding, animate: false })
    expect(map.stop.mock.invocationCallOrder[0]).toBeLessThan(map.fitBounds.mock.invocationCallOrder[0] ?? 0)
    // The max bounds are lifted for the fit and set again around it.
    expect(map.setMaxBounds).toHaveBeenNthCalledWith(1, null)
    expect(map.setMaxBounds).toHaveBeenLastCalledWith('extended')
    expect(afterReset).toHaveBeenCalledTimes(1)
    expect(view.atReset).toBe(true)
    expect(handle.getState().canReset).toBe(false)
  })

  it('ends a move under way when the page asks (a view switch), whatever the buttons allow', () => {
    const { handle, map } = connect({ zoom: 11 })
    handle.settle()
    expect(map.stop).toHaveBeenCalledTimes(1)
  })

  it('stops listening and makes the buttons inert when the map goes away', () => {
    const { handle, detach, listeners } = connect()
    detach()
    expect(handle.getState()).toEqual(MAP_VIEWER_ZOOM_IDLE)
    expect([...listeners.values()].every((set) => set.size === 0)).toBe(true)
  })
})
