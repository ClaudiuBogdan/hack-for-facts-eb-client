import { t } from '@lingui/core/macro'
import { cn } from '@/lib/utils'

/**
 * A later page that failed, at the list's foot (`listReadFailure` → `later-page`): the rows above stay, the sentence
 * is announced, and the retry asks for that page again. The button is beside the announced line, not inside it.
 */
export function ListLaterPageFailed({
  onRetry,
  isRetrying,
  className,
}: {
  readonly onRetry: () => void
  readonly isRetrying: boolean
  readonly className?: string
}) {
  return (
    <div className={cn('flex flex-col gap-2 sm:flex-row sm:items-center', className)} data-later-page-failed>
      <p role="alert" className="text-sm text-foreground">
        {t`Următoarele rânduri nu s-au încărcat; cele de mai sus rămân.`}
      </p>
      <button
        type="button"
        onClick={onRetry}
        disabled={isRetrying}
        className="inline-flex min-h-11 items-center self-start rounded-sm border px-3 text-sm font-medium text-foreground transition-colors hover:bg-muted disabled:opacity-50 pointer-fine:min-h-9"
      >
        {isRetrying ? t`Se încarcă…` : t`Încearcă din nou`}
      </button>
    </div>
  )
}
