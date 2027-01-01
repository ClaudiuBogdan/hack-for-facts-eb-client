import { useRef } from 'react'

type AutoFocusHandler = (event: Event) => void

/**
 * A closed panel gives the focus back to what had it when the panel opened.
 * Radix gives it to the panel's own trigger only: a page that holds `open` and
 * opens the panel by a plain button has none, and a reader with a keyboard
 * would start again from the top. A page that places the focus itself is left
 * alone, and so is a panel whose opener is gone.
 */
export function useReturnFocus({ onOpenAutoFocus, onCloseAutoFocus }: { readonly onOpenAutoFocus?: AutoFocusHandler; readonly onCloseAutoFocus?: AutoFocusHandler }) {
  const opener = useRef<HTMLElement | null>(null)

  return {
    // Runs before the focus moves into the panel.
    onOpenAutoFocus: (event: Event) => {
      const active = document.activeElement
      // Safari gives a clicked button no focus: then the page has it, and Radix looks for its trigger as before.
      opener.current = active instanceof HTMLElement && active !== document.body ? active : null
      onOpenAutoFocus?.(event)
    },
    onCloseAutoFocus: (event: Event) => {
      onCloseAutoFocus?.(event)
      if (event.defaultPrevented) return
      // Something else has it already, another panel or a control the page chose: Radix's own trigger must not take it.
      if (document.activeElement !== null && document.activeElement !== document.body) return event.preventDefault()
      if (!opener.current?.isConnected) return
      event.preventDefault()
      opener.current.focus({ preventScroll: true })
    },
  }
}
