import { t } from '@lingui/core/macro'
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { TOUCH } from './maps-parts'

/**
 * Asked only before deleting something that holds work (saved versions, values); the undo notice follows either way.
 * The confirm is a plain button that calls `onConfirm`; the parent closes the dialog.
 */
export function ConfirmDeleteDialog({
  open,
  question,
  detail,
  action,
  onCancel,
  onConfirm,
}: Readonly<{ open: boolean; question: string; detail: string; action: string; onCancel: () => void; onConfirm: () => void }>) {
  return (
    <AlertDialog open={open} onOpenChange={(next) => (next ? undefined : onCancel())}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{question}</AlertDialogTitle>
          <AlertDialogDescription>{detail}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel className={TOUCH}>{t`Cancel`}</AlertDialogCancel>
          <Button variant="destructive" className={TOUCH} onClick={onConfirm}>
            {action}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
