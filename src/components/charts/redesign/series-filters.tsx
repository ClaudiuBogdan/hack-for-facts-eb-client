import { ChevronDown, Pencil } from 'lucide-react'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import type { Chart } from '@/schemas/charts'
import { Button } from '@/components/ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { cn } from '@/lib/utils'
import { SeriesFilterDisplay } from '../components/filters-details/SeriesFilterDisplay'

/** The browser key today's page already keeps this under, so a reader's choice carries over. */
export const SERIES_FILTERS_OPEN_KEY = 'chart-filters-summary-open'

interface SeriesFiltersProps {
  readonly chart: Chart
  readonly open: boolean
  readonly onOpenChange: (open: boolean) => void
  readonly onEditSeries: (seriesId: string) => void
  readonly className?: string
}

/** What each drawn series is filtered by, read-only, folded away until asked for. */
export function SeriesFilters({ chart, open, onOpenChange, onEditSeries, className }: SeriesFiltersProps) {
  const drawn = chart.series.filter((series) => series.enabled)
  if (drawn.length === 0) return null
  return (
    <Collapsible open={open} onOpenChange={onOpenChange} className={cn('border-t', className)}>
      <CollapsibleTrigger className="flex min-h-11 w-full items-center gap-2 px-4 text-left text-sm font-semibold hover:bg-muted/50 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring md:px-6">
        <Trans>Filters info</Trans>
        <span className="font-normal tabular-nums text-muted-foreground">{drawn.length}</span>
        <ChevronDown className={cn('size-4 text-muted-foreground transition-transform motion-reduce:transition-none', open && 'rotate-180')} aria-hidden="true" />
      </CollapsibleTrigger>
      <CollapsibleContent>
        <ul className="px-4 pb-4 md:px-6 lg:pb-16">
          {drawn.map((series) => (
            <li key={series.id} className="border-t py-3 first:border-t-0 first:pt-1">
              <div className="mb-1.5 flex items-center gap-2">
                <span className="size-2.5 shrink-0 rounded-[3px]" style={{ backgroundColor: series.config.color || chart.config.color }} aria-hidden="true" />
                <h3 className="min-w-0 truncate text-sm font-medium">{series.label}</h3>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="ml-auto size-8 shrink-0 text-muted-foreground hover:text-foreground"
                  onClick={() => onEditSeries(series.id)}
                  aria-label={t`Configurează seria ${series.label}`}
                  title={t`Configurează seria`}
                >
                  <Pencil className="size-4" aria-hidden="true" />
                </Button>
              </div>
              <SeriesFilterDisplay series={series} chart={chart} />
            </li>
          ))}
        </ul>
      </CollapsibleContent>
    </Collapsible>
  )
}
