import { useRef } from 'react'

/**
 * The keyboard's way into and out of a sheet whose button is not its `SheetTrigger`. Radix gives the focus back only
 * to a trigger it knows. Opening puts the focus on the panel, not on its first field: a phone would open its keyboard
 * or its date picker over the panel.
 */
export function useSheetFocus() {
  const opener = useRef<Element | null>(null)
  return {
    onOpenAutoFocus: (event: Event) => {
      event.preventDefault()
      opener.current = document.activeElement
      if (event.currentTarget instanceof HTMLElement) event.currentTarget.focus()
    },
    onCloseAutoFocus: (event: Event) => {
      event.preventDefault()
      if (opener.current instanceof HTMLElement) opener.current.focus()
    },
  }
}
