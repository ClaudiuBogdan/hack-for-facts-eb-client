import { MarkTip } from '@/features/procurement/components/profile/mark-tip'
import { TooltipProvider } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import type { LegalActStatus } from '@/schemas/legal'
import { isUnknownStatus, unknownStatusReason } from '../lib/legal-vocabulary'
import { LegalStatusBadge } from './legal-status-badge'

/**
 * An act's status in a list. An unknown one is a small button that says why on hover, on keyboard focus and on a tap,
 * and nothing more on the row (owner, 22 December 2026); every other status is the plain mark, and none (null) is nothing. Never inside a link: a
 * button cannot be. The act's own page says the reason in sight instead (`act-detail-header.tsx`).
 */
export function ListStatusBadge({ status, className }: { readonly status: LegalActStatus | null; readonly className?: string }) {
  if (!isUnknownStatus(status)) return <LegalStatusBadge status={status} {...(className !== undefined && { className })} />

  return (
    <TooltipProvider>
      <MarkTip tip={unknownStatusReason()}>
        <button
          type="button"
          className="inline-flex min-h-8 shrink-0 cursor-help items-center rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:min-h-6"
        >
          <LegalStatusBadge status={status} className={cn('underline decoration-muted-foreground/60 decoration-dotted underline-offset-4', className)} />
        </button>
      </MarkTip>
    </TooltipProvider>
  )
}
