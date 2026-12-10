import { useRef } from 'react'
import { plural, t } from '@lingui/core/macro'
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { TOUCH } from '@/features/maps-hub/components/maps-parts'

/**
 * Leaving a saved series with changes, in one sentence. A new series never asks: its draft is kept (and listed) in this
 * browser. The dialog opens with no trigger of its own, so it gives the focus back itself (Task 3, M1), unless the save it
 * closed for opened Detalii instead: then the focus goes to the title Detalii marks (Task 11, fix 2).
 */
export function SeriesLeaveDialog({
  open,
  title,
  changes,
  onStay,
  onDiscard,
  onSaveAndLeave,
}: Readonly<{ open: boolean; title: string; changes: number; onStay: () => void; onDiscard: () => void; onSaveAndLeave: () => void }>) {
  // The control that had the focus when the dialog opened: read as the dialog takes the focus, given back on close.
  const returnTo = useRef<HTMLElement | null>(null)
  const count = changes
  const unsaved = plural(count, { one: '# unsaved change', other: '# unsaved changes' })
  return (
    <AlertDialog open={open} onOpenChange={(next) => (next ? undefined : onStay())}>
      <AlertDialogContent
        onOpenAutoFocus={() => {
          returnTo.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          // „Salvează și pleacă” refused (no title) and opened Detalii in its place: the focus goes to the field it marks.
          const opened = document.querySelector<HTMLElement>('[role="dialog"][data-state="open"]')
          if (opened) opened.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
          else returnTo.current?.focus()
        }}
      >
        <AlertDialogHeader>
          <AlertDialogTitle>{t`Leave without saving?`}</AlertDialogTitle>
          <AlertDialogDescription>{t`You have ${unsaved} to “${title}”.`}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter className="gap-2">
          <AlertDialogCancel className={TOUCH}>{t`Stay`}</AlertDialogCancel>
          <Button variant="ghost" className={cn(TOUCH, 'text-destructive hover:text-destructive')} onClick={onDiscard}>
            {t`Leave unsaved`}
          </Button>
          <Button className={TOUCH} onClick={onSaveAndLeave}>
            {t`Save and leave`}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
