import { useEffect, type RefObject } from 'react'

/**
 * Starts the snow and the scarf once the page has nothing better to do. Their
 * code is a chunk of its own, asked for only then; not at all for a reader who
 * prefers less motion or is saving data, who keeps the still scene.
 */
export function useChristmasMotion(heroRef: RefObject<HTMLElement | null>, on: boolean) {
  useEffect(() => {
    const hero = heroRef.current
    if (!on || !hero || typeof window.matchMedia !== 'function') return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    if ((navigator as Navigator & { readonly connection?: { readonly saveData?: boolean } }).connection?.saveData) return
    let stop: (() => void) | undefined
    let left = false
    const start = () => {
      // Decoration: a chunk that does not arrive leaves the still scene, and is nobody's error.
      import('./christmas-motion').then(
        ({ startChristmasMotion }) => {
          if (!left) stop = startChristmasMotion(hero)
        },
        () => undefined,
      )
    }
    const idle = typeof window.requestIdleCallback === 'function' ? window.requestIdleCallback(start, { timeout: 2500 }) : undefined
    const timer = idle === undefined ? window.setTimeout(start, 600) : undefined
    return () => {
      left = true
      if (idle !== undefined) window.cancelIdleCallback(idle)
      window.clearTimeout(timer)
      stop?.()
    }
  }, [heroRef, on])
}
