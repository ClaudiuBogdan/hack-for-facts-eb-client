import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { RefObject } from 'react'
import { t } from '@lingui/core/macro'
import { ROMANIA_BOUNDS } from '@/features/landing/lib/budget-map-style'
import { useEngineCompareData, type EngineCompareMapData } from './engine-compare.data'
import { fitBoundsCamera, type FitCamera } from './engine-compare.style'

/**
 * The frame both variants share: the published map's data, a 480 px frame,
 * the start view (Romania fitted to the frame's inner size), and the marks a
 * measuring script waits on.
 *
 * - `viewer:map-mounted`: this frame mounts (before data, chunk and map).
 * - `viewer:map-engine-mounted`: the engine's chunk is in, the data is
 *   loaded, and the engine commits, just before it builds its MapLibre map.
 * - `viewer:map-first-idle`: MapLibre's first `idle` with the UAT fills drawn;
 *   the frame then carries `data-first-idle="true"`.
 *
 * Each mark carries `{ variant }` in its `detail`, since side by side both
 * variants write the same names. Measure one variant at a time (`?v=a`).
 */

export type EngineVariant = 'A' | 'B'

export interface EngineProps {
  readonly data: EngineCompareMapData
  readonly camera: FitCamera
  readonly frameRef: RefObject<HTMLDivElement | null>
  readonly onFirstIdle: () => void
}

const InteractiveMapEngine = lazy(() => import('./engine-compare.interactive-map').then((module) => ({ default: module.InteractiveMapEngine })))
const LeanMapEngine = lazy(() => import('./engine-compare.lean-map').then((module) => ({ default: module.LeanMapEngine })))

/** Committed with the engine, ahead of it in the tree, so its effect runs before the engine's builds the map. */
function MountMark({ onMounted }: Readonly<{ onMounted: () => void }>) {
  useEffect(() => {
    onMounted()
  }, [onMounted])
  return null
}

export function EngineCompareFrame({ variant }: Readonly<{ variant: EngineVariant }>) {
  const { map, error } = useEngineCompareData()
  const frameRef = useRef<HTMLDivElement>(null)
  // The frame's inner size, read once in the browser: the start view is fitted to it.
  const [size, setSize] = useState<{ readonly width: number; readonly height: number } | null>(null)
  const [firstIdle, setFirstIdle] = useState(false)

  useEffect(() => {
    performance.mark('viewer:map-mounted', { detail: { variant } })
    const frame = frameRef.current
    if (frame) setSize({ width: frame.clientWidth, height: frame.clientHeight })
  }, [variant])

  const camera = useMemo(() => (size ? fitBoundsCamera({ bounds: ROMANIA_BOUNDS, width: size.width, height: size.height }) : null), [size])
  const handleEngineMounted = useCallback(() => {
    performance.mark('viewer:map-engine-mounted', { detail: { variant } })
  }, [variant])
  const handleFirstIdle = useCallback(() => {
    performance.mark('viewer:map-first-idle', { detail: { variant } })
    setFirstIdle(true)
  }, [variant])

  const Engine = variant === 'A' ? InteractiveMapEngine : LeanMapEngine

  return (
    <div className="p-3">
      <div
        ref={frameRef}
        data-map-variant={variant}
        data-first-idle={firstIdle ? 'true' : undefined}
        className="relative h-[480px] w-full overflow-hidden rounded-md border bg-muted/20"
      >
        {error ? (
          <FrameStatus text={error} tone="error" />
        ) : map && camera ? (
          <Suspense fallback={<FrameStatus text={t`Loading the map engine…`} />}>
            <MountMark onMounted={handleEngineMounted} />
            <Engine data={map} camera={camera} frameRef={frameRef} onFirstIdle={handleFirstIdle} />
          </Suspense>
        ) : (
          <FrameStatus text={t`Loading map data…`} />
        )}
      </div>
    </div>
  )
}

function FrameStatus({ text, tone = 'muted' }: Readonly<{ text: string; tone?: 'muted' | 'error' }>) {
  return (
    <div className="absolute inset-0 flex items-center justify-center p-4">
      <p className={tone === 'error' ? 'text-sm text-destructive' : 'text-sm text-muted-foreground'}>{text}</p>
    </div>
  )
}
