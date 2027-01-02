import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { useInView } from 'react-intersection-observer'
import { cn } from '@/lib/utils'
import type { ElectionEvent } from '@/schemas/elections-catalog'
import { useAnnulledDays, useTurnoutDays } from '../../analytics/hooks/use-elections-analytics'
import { useAnalyticsFormat } from '../../analytics/lib/analytics-format'
import { HATCH } from '../../analytics/lib/map-shades'
import { dayDate, specOf } from '../../analytics/lib/turnout-days'
import { ElectionsLoadError } from '../../catalog/catalog-parts'
import { isPartialElection, type View } from '../lib/election-views'
import { BallotCounts } from './ballot-counts'
import { ResultBand, ResultLoading } from './result-frame'

const NEAR = '400px 0px'

/** How many voted, election by election, and what the ballots were. Counts only: no rate the API does not serve. */
export function TurnoutSection({ event, view, label, onlyCountry: unmapped }: {
  readonly event: ElectionEvent
  readonly view: View
  /** Whose ballots these are, where they are not the page's own result. */
  readonly label: string | null
  readonly onlyCountry: boolean
}) {
  const { ref, inView } = useInView({ rootMargin: NEAR, triggerOnce: true })
  const format = useAnalyticsFormat()
  const onlyCountry = unmapped && !event.occurrences.some((day) => day.offices.some((entry) => entry.firstCountyTotal))
  const withYears = event.family !== 'referendum' && event.family !== 'local' && !isPartialElection(event)
  const days = useTurnoutDays(withYears && inView)
  const annulled = useAnnulledDays()
  if (!view.result || view.result.turnout.length === 0) return null
  // One bar an election: the last round of its year.
  const byYear = new Map((days.data ?? []).filter((day) => specOf(day.key).family === event.family && day.voted !== null).map((day) => [dayDate(day.key).slice(0, 4), { voted: day.voted ?? 0, annulled: annulled.has(day.key) }] as const))
  const most = Math.max(1, ...[...byYear.values()].map((day) => day.voted))
  return (
    <ResultBand id="prezenta" title={<Trans>Prezența</Trans>} lede={label || onlyCountry ? <>{label}{label && onlyCountry ? '. ' : null}{onlyCountry ? <Trans>Pentru această alegere, sursa publică numai totalul național, fără județe.</Trans> : null}</> : undefined}>
      <div ref={ref} className="grid grid-cols-1 gap-x-14 gap-y-12 lg:grid-cols-12">
        <div className={cn('min-w-0', withYears ? 'lg:col-span-5' : 'lg:col-span-8')}>
          <BallotCounts result={view.result} referendum={event.family === 'referendum'} />
        </div>
        {withYears ? (
          <div className="min-w-0 lg:order-first lg:col-span-7">
            {days.isError ? (
              <ElectionsLoadError onRetry={() => void days.refetch()}>
                <Trans>Prezența la celelalte alegeri nu s-a încărcat.</Trans>
              </ElectionsLoadError>
            ) : !days.data ? (
              <ResultLoading className="h-64" />
            ) : byYear.size > 1 ? (
              <>
                <h3 className="mb-4 text-sm font-semibold">{event.family === 'presidential' ? t`Câți au votat în ultimul tur, pe ani` : t`Câți au votat, pe ani`}</h3>
                <ol className="space-y-1.5 text-sm">
                  {[...byYear].map(([year, { voted, annulled: isAnnulled }]) => {
                    const here = year === String(event.year)
                    return (
                      <li key={year} aria-current={here ? 'true' : undefined} className={cn('grid grid-cols-[4.5rem_minmax(0,1fr)_6rem] items-center gap-3 tabular-nums', here ? 'font-semibold text-foreground' : 'text-muted-foreground')}>
                        <span>
                          {year}
                          {isAnnulled ? <span className="block text-xs font-normal">{t`anulat`}</span> : null}
                        </span>
                        <span className="h-4 bg-muted/50" aria-hidden="true">
                          <span className={cn('block h-full rounded-r-[3px]', isAnnulled ? HATCH : here ? 'bg-primary' : 'bg-muted-foreground/30')} style={{ width: `${(100 * voted) / most}%` }} />
                        </span>
                        <span className="text-right">{format.n(voted)}</span>
                      </li>
                    )
                  })}
                </ol>
              </>
            ) : null}
          </div>
        ) : null}
      </div>
    </ResultBand>
  )
}
