import { useEffect, useRef, useState } from 'react'
import { ArrowUp } from 'lucide-react'
import { t } from '@lingui/core/macro'

/** How far the window must have scrolled before the button appears: past the first screen or so. */
export const PARLIAMENT_TO_TOP_AFTER_PX = 800

/**
 * The laws reader's floating way back to the start (`ACT_TO_START`, `ActToStartButton`'s `corner` placement), copied
 * rather than imported so the Parliament pages do not depend on the legal reader. Fixed in the corner at every width,
 * above the app's bottom menu (phone) and the Feedback button (from `md`); off paper.
 */
const TO_TOP_CLASS =
  'inline-flex items-center justify-center rounded-md border bg-background text-muted-foreground shadow-sm hover:text-foreground fixed bottom-24 right-4 z-30 size-11 sm:bottom-20 sm:right-[2.125rem] sm:size-10 print:hidden'

/**
 * The heading the focus goes to: the element `targetId` names, else the page's first `h1` inside the app's `<main>`
 * (the app shell has no `h1` of its own), else the document's first `h1`. Each Parliament page's `h1` carries
 * `tabIndex={-1}`, so it can take the focus.
 */
function pageHeading(targetId: string | undefined): HTMLElement | null {
  if (targetId) return document.getElementById(targetId)
  return document.querySelector<HTMLElement>('main h1') ?? document.querySelector<HTMLElement>('h1')
}

/**
 * The Parliament pages' way back to the top (owner, 10 Dec 2026, after the laws page's ↑ button): a bordered square
 * with an arrow, fixed in the corner. Nothing on the server or the first client render (no scroll position there, and
 * a button in the HTML would flash on every first paint); it appears once the window is past
 * `PARLIAMENT_TO_TOP_AFTER_PX`, and is unmounted, not hidden, below it, so it never takes a tab stop it cannot use.
 *
 * On click the window jumps to the top at once (as on laws: a sitting is hundreds of screens long), then the focus
 * goes to the page's `h1` without scrolling, so a keyboard or screen-reader user starts again from the title.
 * `targetId` names that heading when a page already names its own (the sitting page).
 */
export function ParliamentToTopButton({ targetId }: { readonly targetId?: string }) {
  const button = useRef<HTMLButtonElement>(null)
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    // One passive listener, coalesced into an animation frame. The "already scheduled" flag is kept apart from the
    // frame id: clearing the id inside the callback would race with the assignment that stores it.
    let frame = 0
    let scheduled = false
    const read = () => {
      scheduled = false
      const show = window.scrollY > PARLIAMENT_TO_TOP_AFTER_PX
      if (!show && button.current && document.activeElement === button.current) {
        pageHeading(targetId)?.focus({ preventScroll: true })
      }
      setVisible(show)
    }
    const schedule = () => {
      if (scheduled) return
      scheduled = true
      frame = window.requestAnimationFrame(read)
    }

    read()
    window.addEventListener('scroll', schedule, { passive: true })
    return () => {
      if (frame !== 0) window.cancelAnimationFrame(frame)
      window.removeEventListener('scroll', schedule)
    }
  }, [targetId])

  if (!visible) return null

  const toTop = () => {
    window.scrollTo({ top: 0 })
    pageHeading(targetId)?.focus({ preventScroll: true })
  }

  return (
    <button ref={button} type="button" onClick={toTop} aria-label={t`Înapoi sus`} title={t`Înapoi sus`} className={TO_TOP_CLASS}>
      <ArrowUp className="size-4" aria-hidden />
    </button>
  )
}
