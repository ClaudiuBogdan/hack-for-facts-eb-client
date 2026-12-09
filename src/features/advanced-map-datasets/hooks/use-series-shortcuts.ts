import { useEffect, useRef } from 'react'

interface SeriesShortcuts {
  readonly onSave: () => void
  readonly onUndo: () => void
  readonly onRedo: () => void
}

function isTextField(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
}

/**
 * Ctrl/⌘+S saves, anywhere on the page (the field being typed in is committed by the save). Ctrl/⌘+Z undoes, and
 * Ctrl/⌘+⇧+Z or Ctrl/⌘+Y redo, outside a text field and outside a dialog: a field keeps its own undo (R13-M10), and
 * the series behind a dialog would change unseen. Saving works from a dialog too (Detalii). None acts for a key held
 * down or one something else has handled.
 */
export function useSeriesShortcuts(shortcuts: SeriesShortcuts): void {
  const latest = useRef(shortcuts)
  useEffect(() => {
    latest.current = shortcuts
  })
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey || event.repeat || event.defaultPrevented) return
      const key = event.key.toLowerCase()
      if (key === 's') {
        event.preventDefault()
        latest.current.onSave()
        return
      }
      if (isTextField(event.target)) return
      if (event.target instanceof Element && event.target.closest('[role="dialog"], [role="alertdialog"]')) return
      if (key === 'z' && !event.shiftKey) {
        event.preventDefault()
        latest.current.onUndo()
      } else if ((key === 'z' && event.shiftKey) || key === 'y') {
        event.preventDefault()
        latest.current.onRedo()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])
}
