import type { ReactNode } from 'react'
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
  readonly children: ReactNode
}

export function MapViewerOptionsSheet({ open, onOpenChange, title, children }: Readonly<MapViewerOptionsSheetProps>) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        aria-describedby={undefined}
        closeLabel={t`Close`}
        closeClassName="size-11 grid place-items-center right-2 top-2"
        className="flex max-h-[85dvh] flex-col gap-0 rounded-t-lg p-0"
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
