import { useLayoutEffect, useRef, useState } from 'react'
import { t } from '@lingui/core/macro'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { DeferredLandingSearch } from '@/features/landing/components/search/deferred-landing-search'

/**
 * The site-wide search, from anywhere: the phone dock's „Căutare", the analytics pages' quick actions, ⌘K where they
 * are. The landing's search itself, in a dialog — the same field, list, chips and keyboard — so the two never drift.
 *
 * The app shell takes it through `GlobalSearchDialogLoader`, which fetches this code when the page is idle. Its contents
 * mount only when it opens, and the combobox's code comes then if not before (`DeferredLandingSearch`'s plain field
 * holds what is typed meanwhile).
 *
 * The dialog is anchored by its top, so the field stays put while the list under it grows; on a phone the field is at
 * the top of the screen, and the list takes the room left above the keyboard (`useKeyboardRoom`, in the combobox). The
 * list is drawn inside the dialog (`portalContainer`): outside it, the dialog's focus trap, scroll lock and
 * outside-press would take a tap on a row for a tap outside. Escape closes the dialog; a chosen row opens its page and
 * closes it.
 */
export function GlobalSearchDialog({
  open,
  onOpenChange,
}: {
  readonly open: boolean
  readonly onOpenChange: (open: boolean) => void
}) {
  const [content, setContent] = useState<HTMLDivElement | null>(null)
  // What had the focus when the search opened (the dock's button, a quick action), to have it back on close.
  const openerRef = useRef<HTMLElement | null>(null)

  // Before the dialog's contents mount and its field takes the focus.
  useLayoutEffect(() => {
    if (!open) return
    const active = document.activeElement
    openerRef.current = active instanceof HTMLElement && active !== document.body ? active : null
  }, [open])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        ref={setContent}
        hideCloseButton
        // The field takes the focus itself, as a pointer would give it: no keyboard ring on a field the reader tapped open.
        onOpenAutoFocus={(event) => event.preventDefault()}
        // Closing gives the focus back to what opened the search, if it is still on the page (a chosen row may have left it).
        onCloseAutoFocus={(event) => {
          const opener = openerRef.current
          if (!opener?.isConnected) return
          event.preventDefault()
          opener.focus()
        }}
        data-testid="global-search-dialog"
        className="top-3 block w-[calc(100%-2rem)] max-w-2xl translate-y-0 border-0 bg-transparent p-0 shadow-none sm:top-[12vh]"
      >
        <DialogTitle className="sr-only">{t`Căutare`}</DialogTitle>
        <DialogDescription className="sr-only">{t`Caută o primărie, o firmă, un ONG, o lege sau un set de date și deschide-i pagina.`}</DialogDescription>
        <DeferredLandingSearch
          autoFocus="always"
          portalContainer={content}
          placeholder={t`Caută primării, firme, legi…`}
          onSelect={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  )
}
