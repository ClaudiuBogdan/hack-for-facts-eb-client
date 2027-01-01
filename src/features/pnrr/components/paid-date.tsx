import { t } from '@lingui/core/macro'
import { cn } from '@/lib/utils'
import { getPaidMonth } from '../lib/paid-month'

/**
 * The date of the financial percentages, once under the heading they share.
 * Where technical percentages stand under it too, which are as new as the
 * list, the line names what it dates.
 */
export function PaidDate({ withTechnical = false, className }: { readonly withTechnical?: boolean; readonly className?: string }) {
  const paidMonth = getPaidMonth()
  return (
    <span className={cn('block text-xs font-normal normal-case tracking-normal text-[var(--pnrr-muted)]', className)}>
      {withTechnical ? t`Paid: financial progress, end of ${paidMonth}` : t`State at the end of ${paidMonth}`}
    </span>
  )
}
