import { useCallback, useState } from 'react'
import type { AdvancedMapAnalyticsUrlState } from '@/schemas/advanced-map-analytics'
import { isSameEditableMapState, restoreMapStateBeforeDelete } from '../map-delete-undo'

type MapState = AdvancedMapAnalyticsUrlState
export type SetMapState = (updater: MapState | ((previous: MapState) => MapState)) => void

const LIMIT = 50

interface Stacks {
  readonly past: readonly MapState[]
  readonly future: readonly MapState[]
}

const EMPTY: Stacks = { past: [], future: [] }

/** A change worth an undo step: not the view (Hartă/Tabel/Analiză), the camera or a folded panel. */
function isStep(previous: MapState, next: MapState): boolean {
  return !isSameEditableMapState({ ...previous, activeView: next.activeView }, next)
}

/** An earlier state brought back, with the view as it is now. */
function withViewOf(state: MapState, current: MapState): MapState {
  return { ...restoreMapStateBeforeDelete({ stateBefore: state, currentState: current }), activeView: current.activeView }
}

/**
 * Undo and redo of the map editor's state (R13, Task 11): `setMapState` records each change as a step (at most 50),
 * the view aside. A load, a restore or an import goes through the store's own setter and then `clear`. The setter runs
 * its updater at once, as the editor's draft store does; it keeps one identity, so the workspace's callbacks stay put.
 */
export function useMapStateHistory(mapState: MapState, setMapState: SetMapState) {
  const [stacks, setStacks] = useState<Stacks>(EMPTY)

  const record: SetMapState = useCallback(
    (updater) => {
      setMapState((previous) => {
        const next = typeof updater === 'function' ? updater(previous) : updater
        if (isStep(previous, next)) setStacks((current) => ({ past: [...current.past, previous].slice(-LIMIT), future: [] }))
        return next
      })
    },
    [setMapState],
  )

  const undo = () => {
    const previous = stacks.past[stacks.past.length - 1]
    if (!previous) return
    setStacks({ past: stacks.past.slice(0, -1), future: [mapState, ...stacks.future] })
    setMapState(withViewOf(previous, mapState))
  }

  const redo = () => {
    const next = stacks.future[0]
    if (!next) return
    setStacks({ past: [...stacks.past, mapState].slice(-LIMIT), future: stacks.future.slice(1) })
    setMapState(withViewOf(next, mapState))
  }

  const clear = useCallback(() => setStacks(EMPTY), [])

  return { setMapState: record, undo, redo, clear, canUndo: stacks.past.length > 0, canRedo: stacks.future.length > 0 }
}
