import { useEffect, useState, type RefObject } from 'react'

/** Marks a band `data-away` while it is off screen, so what loops in it can rest. */
export function useAway(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const element = ref.current
    if (!element || typeof IntersectionObserver !== 'function') return
    const seen = new IntersectionObserver(([entry]) => element.toggleAttribute('data-away', !entry.isIntersecting))
    seen.observe(element)
    return () => {
      seen.disconnect()
      element.removeAttribute('data-away')
    }
  }, [ref])
}

/** True once a band is within a screen of being reached, and from then on. */
export function useNear(ref: RefObject<HTMLElement | null>) {
  const [near, setNear] = useState(false)
  useEffect(() => {
    const element = ref.current
    if (!element || typeof IntersectionObserver !== 'function') return
    const seen = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return
        seen.disconnect()
        setNear(true)
      },
      { rootMargin: '100% 0px' },
    )
    seen.observe(element)
    return () => seen.disconnect()
  }, [ref])
  return near
}
