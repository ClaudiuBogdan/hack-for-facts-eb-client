import { useEffect, useState } from 'react'
import type { RefObject } from 'react'

/**
 * Phones: `useIsMobile`'s breakpoint and a touch screen. Wider screens keep their popups' own measurement, and a desktop
 * window made shorter never scrolls the page.
 */
const PHONE_VIEWPORT = '(max-width: 767px) and (pointer: coarse)'

/**
 * How much the visual viewport has to shrink, since the field got the focus, to be the keyboard up. Counted from that
 * moment, not from the last resize, so a keyboard that rises in several small steps still counts. Smaller shrinks (the
 * address bar coming back, the suggestion strip) do not move the field, and it moves once per keyboard, so the pin
 * never fights the reader's own scrolling.
 */
const KEYBOARD_MIN_HEIGHT = 100

/**
 * The height a panel under a field may take: from the field's bottom (plus the gap between them) to the bottom of
 * what the reader sees, nothing in between, so no strip of page shows under the panel. Coordinates as Chromium gives
 * them: the visual viewport's offset and height (`window.visualViewport`) and the field's client rect.
 */
export function roomBelow({
  viewportTop,
  viewportHeight,
  fieldBottom,
  gap = 0,
}: {
  readonly viewportTop: number
  readonly viewportHeight: number
  readonly fieldBottom: number
  readonly gap?: number
}): number {
  return Math.max(0, Math.floor(viewportTop + viewportHeight - fieldBottom - gap))
}

/**
 * A search field on a phone, with the keyboard open.
 *
 * The keyboard shrinks the visual viewport and leaves the layout viewport as it was (Chrome on Android since 108,
 * Safari always), so the page is not resized and `vh`/`dvh` do not move. Two things follow:
 *
 * - `pinToTop`: the field's scroll to the top runs at focus, before the keyboard is up, and the browser's own scroll
 *   to keep the focused field above the rising keyboard can cut it short (likely what left the field mid-screen on
 *   the owner's phone, 2 December 2026; not reproduced on a device). When the visual viewport shrinks by a keyboard
 *   with the field focused, the field is put at the top again, at once (a `scroll-mt-*` on the field keeps its focus
 *   ring in view).
 * - `room`: the height a panel under the field may take, measured against the visual viewport while the field holds
 *   the focus on a phone; null otherwise. For panels with no measurement of their own (a `vh` cap).
 *
 * Nothing is read during render: the room is null on the server and on the first render.
 */
export function useKeyboardRoom({
  fieldRef,
  pinToTop = false,
  gap = 0,
}: {
  readonly fieldRef: RefObject<HTMLElement | null>
  readonly pinToTop?: boolean
  /** The space between the field and the panel under it. */
  readonly gap?: number
}): { readonly room: number | null } {
  const [room, setRoom] = useState<number | null>(null)

  useEffect(() => {
    const viewport = window.visualViewport
    if (!viewport) return undefined
    const phone = window.matchMedia(PHONE_VIEWPORT)
    // The visual viewport's height when the field got the focus (null while it does not have it), and whether the
    // field has been pinned for the keyboard now up.
    let focusHeight: number | null = null
    let pinned = false

    const focusedField = () => {
      const field = fieldRef.current
      return field && phone.matches && field.contains(document.activeElement) ? field : null
    }
    const measure = () => {
      const field = focusedField()
      if (!field) {
        focusHeight = null
        pinned = false
      } else if (focusHeight === null) {
        focusHeight = viewport.height
      }
      setRoom(field ? roomBelow({ viewportTop: viewport.offsetTop, viewportHeight: viewport.height, fieldBottom: field.getBoundingClientRect().bottom, gap }) : null)
    }
    const onResize = () => {
      const field = focusedField()
      if (field && focusHeight !== null) {
        const keyboardUp = focusHeight - viewport.height >= KEYBOARD_MIN_HEIGHT
        if (pinToTop && keyboardUp && !pinned) field.scrollIntoView({ block: 'start', behavior: 'instant' })
        // A keyboard put away with the focus kept: the next one pins again.
        pinned = keyboardUp
      }
      measure()
    }

    viewport.addEventListener('resize', onResize)
    viewport.addEventListener('scroll', measure)
    window.addEventListener('scroll', measure, { passive: true })
    document.addEventListener('focusin', measure)
    document.addEventListener('focusout', measure)
    measure()
    return () => {
      viewport.removeEventListener('resize', onResize)
      viewport.removeEventListener('scroll', measure)
      window.removeEventListener('scroll', measure)
      document.removeEventListener('focusin', measure)
      document.removeEventListener('focusout', measure)
    }
  }, [fieldRef, pinToTop, gap])

  return { room }
}
