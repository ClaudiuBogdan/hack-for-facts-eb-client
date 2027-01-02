import type { ReactNode } from 'react'
import { Button } from '@/components/ui/button'

interface NoticeProps {
  readonly children: ReactNode
  readonly action: ReactNode
  readonly onAction: () => void
  readonly isBusy?: boolean
}

/** What the page could not do as asked, with the one way out of it. */
export function Notice({ children, action, onAction, isBusy = false }: NoticeProps) {
  return (
    <div className="mt-3 flex flex-wrap items-center gap-x-4 border-l-2 border-primary bg-muted/50 px-3 py-1 text-sm">
      <p role="status" className="py-2">
        {children}
      </p>
      {action === null ? null : (
        <Button
          type="button"
          variant="link"
          className="h-11 px-0 text-primary underline underline-offset-4 sm:h-9"
          disabled={isBusy}
          onClick={onAction}
        >
          {action}
        </Button>
      )}
    </div>
  )
}
