import { useEffect, useMemo } from 'react'
import { uatHitTest } from './uat-map-hit'
import type { UatMapGeometry } from './uat-map-geometry'

export function useUatHitTest(geometry: UatMapGeometry) {
  const index = useMemo(() => uatHitTest(geometry), [geometry])
  useEffect(() => {
    if (typeof requestIdleCallback !== 'function') return
    const handle = requestIdleCallback(() => void index.prepare())
    return () => cancelIdleCallback(handle)
  }, [index])
  return index
}
