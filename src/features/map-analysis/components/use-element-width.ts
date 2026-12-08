import { useCallback, useEffect, useRef, useState } from 'react'

/**
 * An element's content width, measured in the browser (a ResizeObserver); 0 on the server and before the first
 * measure. A change of height alone (a list opening below a chart) renders nothing again.
 */
export function useElementWidth<T extends HTMLElement>(): readonly [(element: T | null) => void, number] {
  const [width, setWidth] = useState(0)
  const observer = useRef<ResizeObserver | null>(null)
  // The width last set: React may render once more for a state set to the same value, so it is not set at all.
  const last = useRef(0)
  const ref = useCallback((element: T | null) => {
    observer.current?.disconnect()
    observer.current = null
    if (!element || typeof ResizeObserver === 'undefined') return
    const next = new ResizeObserver((entries) => {
      const box = entries[0]?.contentRect
      if (!box) return
      const measured = Math.round(box.width)
      if (measured === last.current) return
      last.current = measured
      setWidth(measured)
    })
    next.observe(element)
    observer.current = next
  }, [])
  useEffect(() => () => observer.current?.disconnect(), [])
  return [ref, width]
}
