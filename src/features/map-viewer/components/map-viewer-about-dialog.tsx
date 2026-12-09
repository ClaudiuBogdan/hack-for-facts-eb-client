import { useEffect, useRef, type ReactNode } from 'react'
import { t } from '@lingui/core/macro'
import { X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogClose, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import type { MapViewerModel } from '../model/map-viewer-model'
import { MapViewerDescription } from './map-viewer-description'
import { mapViewerSource } from '../model/map-viewer-source'

/**
 * „About this map": the title, the whole description (Markdown, images as their alt text), the source and the map's
 * notes. Its body scrolls inside 80 % of the window. Opened at the notes (from the Notes marker), the notes' heading
 * takes the focus, which brings it into view. Esc and the close button close it, and the focus goes back to the button
 * that opened it (`opener`: Radix returns it only to a `DialogTrigger`, and this dialog has two openers outside it).
 */

export type MapViewerAboutAt = 'top' | 'notes'

export interface MapViewerAboutDialogProps {
  readonly model: MapViewerModel
  /** The description shown, when the page has its own (the prototype's long sample); the model's otherwise. */
  readonly description?: string
  /** Closed when null; otherwise where it opens. */
  readonly at: MapViewerAboutAt | null
  /** The button that opened it, which takes the focus back on close. */
  readonly opener?: HTMLElement | null
  readonly onClose: () => void
  /** The page's own notes under the source (the public page's population methodology). */
  readonly children?: ReactNode
}

export function MapViewerAboutDialog({ model, description, at, opener, onClose, children }: Readonly<MapViewerAboutDialogProps>) {
  const notesRef = useRef<HTMLHeadingElement>(null)
  // Kept past the close: the page clears its opener as it closes the dialog, before the focus goes back.
  const openerRef = useRef<HTMLElement | null>(null)
  useEffect(() => {
    if (opener) openerRef.current = opener
  }, [opener])
  const { text, notes } = mapViewerSource(model)
  const markdown = description ?? model.description

  return (
    <Dialog open={at !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        hideCloseButton
        aria-describedby={undefined}
        className="flex max-h-[80vh] max-w-2xl flex-col gap-0 p-0"
        onOpenAutoFocus={(event) => {
          if (at !== 'notes' || !notesRef.current) return
          event.preventDefault()
          notesRef.current.focus()
        }}
        onCloseAutoFocus={(event) => {
          const target = openerRef.current
          if (!target?.isConnected) return
          event.preventDefault()
          target.focus()
        }}
      >
        <DialogHeader className="shrink-0 space-y-1 px-6 pt-5 pr-14 pb-3 text-left">
          <p className="text-xs text-muted-foreground">{t`About this map`}</p>
          <DialogTitle className="text-lg leading-snug font-semibold tracking-tight break-words">{model.title || t`About this map`}</DialogTitle>
        </DialogHeader>
        <DialogClose asChild>
          <Button type="button" variant="ghost" size="icon" className="absolute top-3 right-3 size-9" aria-label={t`Close`}>
            <X className="size-4" aria-hidden="true" />
          </Button>
        </DialogClose>
        <div data-about-body="" className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-6 pb-6">
          <MapViewerDescription markdown={markdown} clamp={false} />
          <p className="text-xs text-muted-foreground">{text}</p>
          {children}
          {notes.length > 0 ? (
            <section aria-labelledby="map-viewer-about-notes" className="space-y-2">
              <h3 ref={notesRef} id="map-viewer-about-notes" tabIndex={-1} className="flex items-baseline gap-2 text-xs font-medium text-foreground outline-none">
                <span>{t`Notes`}</span>
                <span className="tabular-nums text-muted-foreground">{notes.length}</span>
              </h3>
              <ul className="space-y-1.5 text-sm leading-relaxed text-muted-foreground">
                {notes.map((note) => (
                  <li key={note} className="break-words">
                    {note}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  )
}
