import { useCallback, useEffect, useRef, useState } from 'react'

/**
 * An element's content width, measured in the browser (a ResizeObserver). Before the first measure, and on the server,
 * it is `initialWidth` (0 by default), the same on both sides, so the hydration render matches the server's HTML;
 * `measured` says whether the width is the element's own yet. A change of height alone (a list opening below a chart)
 * renders nothing again, nor does a width of 0 (the element hidden with `display: none`): it keeps the last width, so
 * what is drawn for it stays mounted.
 */
export function useElementWidth<T extends HTMLElement>(initialWidth = 0): readonly [(element: T | null) => void, number, boolean] {
  const [state, setState] = useState({ width: initialWidth, measured: false })
  const observer = useRef<ResizeObserver | null>(null)
  // The width last set: React may render once more for a state set to the same value, so it is not set at all.
  const last = useRef<number | null>(null)
  const ref = useCallback((element: T | null) => {
    observer.current?.disconnect()
    observer.current = null
    if (!element || typeof ResizeObserver === 'undefined') return
    const next = new ResizeObserver((entries) => {
      const box = entries[0]?.contentRect
      if (!box) return
      const measured = Math.round(box.width)
      if (measured === 0 || measured === last.current) return
      last.current = measured
      setState({ width: measured, measured: true })
    })
    next.observe(element)
    observer.current = next
  }, [])
  useEffect(() => () => observer.current?.disconnect(), [])
  return [ref, state.width, state.measured]
}
