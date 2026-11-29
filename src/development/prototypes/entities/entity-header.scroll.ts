/**
 * The live header's compact-bar mechanics, lifted as they are from `challenge-entity-analysis-header.tsx` (frame,
 * scroll, enter and cleanup effects, and the name's scroll-to-top): the bar shows when the reader scrolls down past
 * 320 px and hides on any scroll up; its left edge and width follow the hero frame. Only the bar's look is being
 * decided, so the behaviour must not differ from the page's.
 */
import { useEffect, useRef, useState, type MouseEvent, type RefObject } from 'react'

const COMPACT_HEADER_SHOW_THRESHOLD = 320

type Frame = { readonly left: number; readonly width: number }

export function useCompactHeader(heroRef: RefObject<HTMLElement | null>): {
  readonly hasRendered: boolean
  readonly isVisible: boolean
  readonly frame: Frame | null
  readonly scrollToTop: (event: MouseEvent<HTMLButtonElement>) => void
} {
  const enterFrameRef = useRef<number | null>(null)
  const scrollFrameRef = useRef<number | null>(null)
  const lastScrollYRef = useRef(0)
  const shouldShowRef = useRef(false)
  const [shouldShow, setShouldShow] = useState(false)
  const [hasRendered, setHasRendered] = useState(false)
  const [isVisible, setIsVisible] = useState(false)
  const [frame, setFrame] = useState<Frame | null>(null)

  useEffect(() => {
    const syncFrame = () => {
      const hero = heroRef.current
      if (!hero) return
      const next = hero.getBoundingClientRect()
      if (next.width <= 0) return
      setFrame((current) => (current && current.left === next.left && current.width === next.width ? current : { left: next.left, width: next.width }))
    }
    syncFrame()
    window.addEventListener('resize', syncFrame)
    return () => window.removeEventListener('resize', syncFrame)
  }, [heroRef])

  useEffect(() => {
    const getScrollY = () => window.pageYOffset || document.documentElement.scrollTop || 0
    lastScrollYRef.current = getScrollY()
    const handleScroll = () => {
      if (scrollFrameRef.current !== null) return
      scrollFrameRef.current = window.requestAnimationFrame(() => {
        scrollFrameRef.current = null
        const currentY = getScrollY()
        const delta = currentY - lastScrollYRef.current
        const next = currentY > COMPACT_HEADER_SHOW_THRESHOLD && delta > 0
        if (next !== shouldShowRef.current) {
          shouldShowRef.current = next
          setShouldShow(next)
        }
        lastScrollYRef.current = currentY
      })
    }
    window.addEventListener('scroll', handleScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', handleScroll)
      if (scrollFrameRef.current !== null) {
        window.cancelAnimationFrame(scrollFrameRef.current)
        scrollFrameRef.current = null
      }
    }
  }, [])

  useEffect(() => {
    const syncFrame = () => {
      const hero = heroRef.current
      if (!hero) return
      const next = hero.getBoundingClientRect()
      if (next.width <= 0) return
      setFrame((current) => (current && current.left === next.left && current.width === next.width ? current : { left: next.left, width: next.width }))
    }
    if (shouldShow) {
      syncFrame()
      if (!hasRendered) {
        setHasRendered(true)
        return
      }
      enterFrameRef.current = window.requestAnimationFrame(() => setIsVisible(true))
      return
    }
    setIsVisible(false)
    return () => {
      if (enterFrameRef.current !== null) {
        window.cancelAnimationFrame(enterFrameRef.current)
        enterFrameRef.current = null
      }
    }
  }, [hasRendered, shouldShow, heroRef])

  useEffect(
    () => () => {
      if (enterFrameRef.current !== null) window.cancelAnimationFrame(enterFrameRef.current)
    },
    [],
  )

  const scrollToTop = (event: MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation()
    const prefersReducedMotion = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    window.scrollTo({ top: 0, behavior: prefersReducedMotion ? 'auto' : 'smooth' })
  }

  return { hasRendered, isVisible, frame, scrollToTop }
}
