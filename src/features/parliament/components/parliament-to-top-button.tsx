import { useEffect, useState } from 'react'
import { ArrowUp } from 'lucide-react'
import { t } from '@lingui/core/macro'
import { cn } from '@/lib/utils'

/** How far the window must have scrolled before the button appears: past the first screen or so. */
export const PARLIAMENT_TO_TOP_AFTER_PX = 800

/** The laws reader's way back to the start (`ACT_TO_START`), copied rather than imported so the Parliament pages do not depend on the legal reader. */
const TO_TOP_LOOK = 'inline-flex items-center justify-center rounded-md border bg-background text-muted-foreground shadow-sm hover:text-foreground'

/**
 * `corner`: the laws reader's `corner` placement at every width. Fixed in the window's corner, above the app's bottom
 * menu (phone) and the Feedback button (from `md`).
 */
const CORNER = 'fixed bottom-24 right-4 z-30 size-11 sm:bottom-20 sm:right-[2.125rem] sm:size-10'

/**
 * `column`: the corner below `lg`; from `lg`, the laws reader's `column` placement. The holder is a zero-height sticky
 * line at the end of the column it is mounted in, riding 80 px over the window's foot, and the button stands 16 px to
 * the right of that column, beside the text's lower right corner rather than in the window's corner. One button at
 * every width, so one tab stop.
 */
const COLUMN_HOLDER = 'h-0 lg:pointer-events-none lg:sticky lg:bottom-20 lg:z-30'
const COLUMN_BUTTON = 'lg:pointer-events-auto lg:absolute lg:bottom-0 lg:left-full lg:right-auto lg:ml-4 lg:size-10'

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
 * `targetId` names that heading when the page has more than one `h1` (the agenda day, still in the old shell) or
 * already names its own (the sitting page). `placement` is `corner` on every page but the sitting, where the button
 * stands beside the text from `lg` (owner, 10 Dec 2026: „as in law page"); `column` is mounted at the end of the text's column.
 */
export function ParliamentToTopButton({
  targetId,
  placement = 'corner',
}: {
  readonly targetId?: string
  readonly placement?: 'corner' | 'column'
}) {
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    // One passive listener, coalesced into an animation frame. The "already scheduled" flag is kept apart from the
    // frame id: clearing the id inside the callback would race with the assignment that stores it.
    let frame = 0
    let scheduled = false
    const read = () => {
      scheduled = false
      setVisible(window.scrollY > PARLIAMENT_TO_TOP_AFTER_PX)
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
  }, [])

  if (!visible) return null

  const toTop = () => {
    window.scrollTo({ top: 0 })
    pageHeading(targetId)?.focus({ preventScroll: true })
  }

  const button = (className: string) => (
    <button type="button" onClick={toTop} aria-label={t`Înapoi sus`} title={t`Înapoi sus`} className={cn(TO_TOP_LOOK, CORNER, className)}>
      <ArrowUp className="size-4" aria-hidden />
    </button>
  )
  if (placement === 'corner') return button('print:hidden')
  return <div className={cn(COLUMN_HOLDER, 'print:hidden')}>{button(COLUMN_BUTTON)}</div>
}
