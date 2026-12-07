import { useEffect, useRef, type ReactNode } from 'react'
import { t } from '@lingui/core/macro'
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet'

/**
 * The phone's options: a sheet from the bottom, at most 85 % of the screen. Its title row and close button stay put;
 * the body under them scrolls on its own, so a long description never pushes the rest out of reach.
 */

export interface MapViewerOptionsSheetProps {
  readonly open: boolean
  readonly onOpenChange: (open: boolean) => void
  readonly title: string
  /** The button that opened the sheet: the focus goes back to it on close (Radix does so only for a `SheetTrigger`). */
  readonly opener?: HTMLElement | null
  readonly children: ReactNode
}

export function MapViewerOptionsSheet({ open, onOpenChange, title, opener, children }: Readonly<MapViewerOptionsSheetProps>) {
  // Kept past the close, as the About dialog keeps its opener.
  const openerRef = useRef<HTMLElement | null>(null)
  useEffect(() => {
    if (opener) openerRef.current = opener
  }, [opener])
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        aria-describedby={undefined}
        closeLabel={t`Close`}
        closeClassName="size-11 grid place-items-center right-2 top-2"
        className="flex max-h-[85dvh] flex-col gap-0 rounded-t-lg p-0"
        onCloseAutoFocus={(event) => {
          const target = openerRef.current
          if (!target?.isConnected) return
          event.preventDefault()
          target.focus()
        }}
      >
        <SheetHeader className="shrink-0 space-y-0 border-b px-4 pt-5 pb-3 pr-14 text-left">
          <SheetTitle className="text-base leading-tight break-words">{title}</SheetTitle>
        </SheetHeader>
        <div data-sheet-body="" className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-4 pb-6">
          {children}
        </div>
      </SheetContent>
    </Sheet>
  )
}
