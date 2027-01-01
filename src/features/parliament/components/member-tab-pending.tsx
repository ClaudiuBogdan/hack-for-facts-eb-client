import { t } from '@lingui/core/macro'
import { Skeleton } from '@/components/ui/skeleton'

/**
 * What a member tab shows under its heading until its first read answers, also while that read is paused with no
 * connection: a block for the eye, a word for a screen reader.
 */
export function MemberTabPending() {
  return (
    <div>
      <p className="sr-only" role="status">
        {t`Se încarcă`}
      </p>
      <Skeleton className="h-48 w-full rounded-none" />
    </div>
  )
}
