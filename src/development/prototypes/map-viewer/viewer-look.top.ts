import { useEffect, useState, type CSSProperties, type RefObject } from 'react'

/**
 * The prototype's top above the viewer, measured (the public page sizes its frame with CSS instead, a flex column the
 * app shell makes the window's height): the frame is the window's height less what sits above it in the page
 * (`--viewer-top`), so the map fills the window under it. What sits above changes with the page: the data notice
 * („Lucrăm încă la această pagină") is several lines on a phone, one band on a desktop, and goes when it is dismissed;
 * the prototype's harness has its own bars. None of it is a constant the viewer could know.
 *
 * - Measured in the browser, after the first render, as the element's distance from the document's top (scrolling
 *   does not change it), and again when the window or the document's body changes size: a dismissed notice shrinks
 *   the body, the frame itself does not change.
 * - Before it is measured (the server's render, the hydration render) the variable is unset and the frame takes the
 *   window's height (`var(--viewer-top, 0px)`).
 */

const sameTop = (left: number | undefined, right: number) => left !== undefined && Math.abs(left - right) < 0.5

/** The element's distance from the document's top, rounded to the pixel. */
export function documentTopOf(element: Element): number {
  return Math.max(0, Math.round(element.getBoundingClientRect().top + window.scrollY))
}

export function useViewerTop(ref: RefObject<HTMLElement | null>): CSSProperties | undefined {
  const [top, setTop] = useState<number | undefined>(undefined)

  useEffect(() => {
    const element = ref.current
    if (!element) return
    const measure = () => {
      const next = documentTopOf(element)
      setTop((previous) => (sameTop(previous, next) ? previous : next))
    }
    measure()
    window.addEventListener('resize', measure)
    const observer = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(measure)
    observer?.observe(document.body)
    return () => {
      window.removeEventListener('resize', measure)
      observer?.disconnect()
    }
  }, [ref])

  return top === undefined ? undefined : ({ ['--viewer-top' as string]: `${top}px` } as CSSProperties)
}
