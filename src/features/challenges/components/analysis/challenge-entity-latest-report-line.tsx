import { t } from '@lingui/core/macro'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'
import type { ChallengeLocale } from '../../types'
import { reportMonthLabel, useLatestEntityReport, type LatestReportParams, type LatestReportStatus } from './challenge-entity-latest-report'

/**
 * „Ultimul raport: octombrie 2026”: how current the entity's figures are, the newest month with published figures
 * (commitments: the newest report). Its room is kept while it loads and when there is nothing to say, so the header
 * never moves.
 */
export function ChallengeEntityLatestReportLine({
  entityCui,
  reportType,
  mainCreditorCui,
  locale,
  className,
}: LatestReportParams & { readonly locale: ChallengeLocale; readonly className?: string }) {
  const latest = useLatestEntityReport({ entityCui, reportType, mainCreditorCui })
  const month = latest.status === 'ready' ? reportMonthLabel(latest.reportDate, locale) : null
  const status: LatestReportStatus = latest.status === 'ready' && !month ? 'none' : latest.status

  return (
    <div data-testid="entity-latest-report" data-state={status} className={cn('min-h-5 text-sm text-muted-foreground', className)}>
      {status === 'pending' ? <Skeleton data-slot="skeleton" aria-hidden="true" className="h-4 w-40" /> : null}
      {month ? t`Ultimul raport: ${month}` : null}
    </div>
  )
}
