import { cn } from '@/lib/utils'
import { holdsOldPortal } from '../../lib/direct-years'
import { oldPortalText } from '../../lib/home-format'

/**
 * Beside a number of direct purchases that holds January to March 2018, never beside a sum alone (owner, 25 December
 * 2026); nothing for any other span. `from` and `to` are months (`2018-01`) or years (`2018`).
 */
export function OldPortalNote({ from, to = from, className }: { readonly from: string; readonly to?: string; readonly className?: string }) {
  if (!holdsOldPortal(from, to)) return null
  return <p className={cn('text-xs text-muted-foreground', className)}>{oldPortalText()}</p>
}
