import { useEffect, useRef, useState } from 'react'

/** An element's laid-out height, kept current: the chart is drawn at a height in pixels, and its room is set by the layout. */
export function useElementHeight<T extends HTMLElement>(fallback: number) {
  const ref = useRef<T | null>(null)
  const [height, setHeight] = useState(fallback)

  useEffect(() => {
    const element = ref.current
    if (!element || typeof ResizeObserver === 'undefined') return
    const measure = () => {
      const next = Math.round(element.clientHeight)
      if (next > 0) setHeight((previous) => (previous === next ? previous : next))
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  return [ref, height] as const
}
