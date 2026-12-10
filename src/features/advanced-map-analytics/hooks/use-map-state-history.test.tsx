import { useSyncExternalStore } from 'react'
import { act, renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { AdvancedMapAnalyticsUrlStateSchema, type AdvancedMapAnalyticsUrlState } from '@/schemas/advanced-map-analytics'
import { useMapStateHistory } from './use-map-state-history'

type MapState = AdvancedMapAnalyticsUrlState
type Updater = MapState | ((previous: MapState) => MapState)

/** The editor's draft store in small: it runs an updater at once, as zustand does. */
function createStore(initial: MapState) {
  let state = initial
  const listeners = new Set<() => void>()
  return {
    get: () => state,
    set: (updater: Updater) => {
      state = typeof updater === 'function' ? updater(state) : updater
      for (const listener of listeners) listener()
    },
    subscribe: (listener: () => void) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
  }
}

function setup(overrides: Record<string, unknown> = {}) {
  const store = createStore(
    AdvancedMapAnalyticsUrlStateSchema.parse({
      mapName: 'Metro',
      series: [
        { type: 'geojson-dataset-series', id: 's1', datasetKey: 'annualPopulation', year: 2024, enabled: true },
        { type: 'geojson-dataset-series', id: 's2', datasetKey: 'insPop2021', enabled: true },
      ],
      ...overrides,
    }),
  )
  const hook = renderHook(() => {
    const mapState = useSyncExternalStore(store.subscribe, store.get, store.get)
    return useMapStateHistory(mapState, store.set)
  })
  return { store, hook }
}

const toggleSecond = (state: MapState): MapState => ({ ...state, series: state.series.map((item) => (item.id === 's2' ? { ...item, enabled: !item.enabled } : item)) })
const enabledOfSecond = (state: MapState) => state.series.find((item) => item.id === 's2')?.enabled

describe('useMapStateHistory', () => {
  it('undo after a series toggle restores it and redo re-applies it', () => {
    const { store, hook } = setup()
    expect(hook.result.current.canUndo).toBe(false)

    act(() => hook.result.current.setMapState(toggleSecond))
    expect(enabledOfSecond(store.get())).toBe(false)
    expect(hook.result.current.canUndo).toBe(true)

    act(() => hook.result.current.undo())
    expect(enabledOfSecond(store.get())).toBe(true)
    expect(hook.result.current.canUndo).toBe(false)
    expect(hook.result.current.canRedo).toBe(true)

    act(() => hook.result.current.redo())
    expect(enabledOfSecond(store.get())).toBe(false)
    expect(hook.result.current.canRedo).toBe(false)
    expect(hook.result.current.canUndo).toBe(true)
  })

  it('takes a value as well as an updater', () => {
    const { store, hook } = setup()
    act(() => hook.result.current.setMapState({ ...store.get(), mapName: 'Renamed' }))
    act(() => hook.result.current.undo())
    expect(store.get().mapName).toBe('Metro')
  })

  it('records no step for the view: Map/Table, the camera, a folded panel', () => {
    const { store, hook } = setup()
    act(() => hook.result.current.setMapState((state) => ({ ...state, activeView: 'table' })))
    act(() => hook.result.current.setMapState((state) => ({ ...state, mapZoom: 9, mapCenter: [45, 24] })))
    act(() => hook.result.current.setMapState((state) => ({ ...state, seriesPanelCollapsed: true })))
    act(() => hook.result.current.setMapState((state) => ({ ...state })))
    expect(hook.result.current.canUndo).toBe(false)
    expect(store.get().activeView).toBe('table')
  })

  it('an undo keeps the view as it is now', () => {
    const { store, hook } = setup()
    act(() => hook.result.current.setMapState(toggleSecond))
    act(() => hook.result.current.setMapState((state) => ({ ...state, activeView: 'analytics', mapZoom: 10 })))
    act(() => hook.result.current.undo())
    expect(enabledOfSecond(store.get())).toBe(true)
    expect(store.get().activeView).toBe('analytics')
    expect(store.get().mapZoom).toBe(10)
  })

  it('a new change after an undo drops the redo', () => {
    const { store, hook } = setup()
    act(() => hook.result.current.setMapState(toggleSecond))
    act(() => hook.result.current.undo())
    act(() => hook.result.current.setMapState((state) => ({ ...state, mapName: 'Other' })))
    expect(hook.result.current.canRedo).toBe(false)
    expect(store.get().mapName).toBe('Other')
  })

  it('keeps at most 50 steps', () => {
    const { store, hook } = setup()
    for (let step = 1; step <= 60; step += 1) act(() => hook.result.current.setMapState((state) => ({ ...state, mapName: `Name ${step}` })))
    for (let step = 0; step < 60; step += 1) act(() => hook.result.current.undo())
    expect(store.get().mapName).toBe('Name 10')
    expect(hook.result.current.canUndo).toBe(false)
  })

  it('clear forgets both ways (a load, a restore, an import)', () => {
    const { hook } = setup()
    act(() => hook.result.current.setMapState(toggleSecond))
    act(() => hook.result.current.setMapState(toggleSecond))
    act(() => hook.result.current.undo())
    act(() => hook.result.current.clear())
    expect(hook.result.current.canUndo).toBe(false)
    expect(hook.result.current.canRedo).toBe(false)
  })

  it('gives the same setter on every render, so the workspace callbacks stay put', () => {
    const { hook } = setup()
    const first = hook.result.current.setMapState
    act(() => hook.result.current.setMapState(toggleSecond))
    expect(hook.result.current.setMapState).toBe(first)
  })
})
