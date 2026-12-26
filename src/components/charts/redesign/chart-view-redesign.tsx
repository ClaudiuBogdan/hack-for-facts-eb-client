import { Link } from '@tanstack/react-router'
import { SlidersHorizontal } from 'lucide-react'
import { t } from '@lingui/core/macro'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { usePersistedState } from '@/lib/hooks/usePersistedState'
import { cn } from '@/lib/utils'
import type { Chart } from '@/schemas/charts'
import { ChartCoverageNotice } from '../components/chart-coverage-notice'
import { ChartDataError } from '../components/ChartDataError'
import type { AnnotationPositionChange } from '../components/chart-renderer/components/interfaces'
import { filteredSeriesIds } from '../hooks/filtered-series'
import { useChartStore } from '../hooks/useChartStore'
import { useCopyPasteChart } from '../hooks/useCopyPaste'
import { useCopyPasteAnnotations } from '../hooks/useCopyPasteAnnotations'
import { AnnotationSection } from './annotation-section'
import { ChartFigure } from './chart-figure'
import { ChartToolbar, type ChartHistoryControls } from './chart-toolbar'
import { ChartTypeSelect, DisplaySwitches } from './display-settings'
import { SeriesSection } from './series-section'
import { useChartViewData, type ChartViewData } from './use-chart-view-data'

interface ChartViewRedesignProps {
  /** The page's one undo history: the buttons act on the same steps as Ctrl+Z and Ctrl+Shift+Z. */
  readonly history: ChartHistoryControls
}

/** The address's keys that are the site's, not this page's (`lang`): all the way home carries. */
const siteKeys = (previous: Record<string, unknown>): Record<string, unknown> => (typeof previous.lang === 'string' ? { lang: previous.lang } : {})

/** Whether each series' filters are listed in its row: the browser key the earlier page kept it under. */
const SERIES_FILTERS_OPEN_KEY = 'chart-filters-summary-open'

/**
 * The chart page: the chart as a document, a bar of what it shows and what can be done with it, then its series and
 * annotations as tables. The store's actions, the address, the clipboard and keyboard, and the export target are the
 * ones the chart pages have always used.
 */
export function ChartViewRedesign({ history }: ChartViewRedesignProps) {
  const store = useChartStore()
  const { chart, addSeries, updateAnnotation } = store
  const data = useChartViewData(chart)
  // Each of these listens for a paste on the whole page, so each is mounted once, here.
  const { duplicateSeries, copySeries, copyChart } = useCopyPasteChart(data.dataSeriesMap)
  const { copyAnnotation } = useCopyPasteAnnotations()
  const [filtersOpen, setFiltersOpen] = usePersistedState(SERIES_FILTERS_OPEN_KEY, false)

  const moveAnnotation = (change: AnnotationPositionChange) => updateAnnotation(change.annotationId, (previous) => ({ ...previous, ...change.position }))

  return (
    <div className="mx-auto w-full max-w-5xl px-4 pb-20 pt-5 [font-feature-settings:'ss03'] md:px-6" data-charts-page="chart">
      <WayHome />
      {/* Not sticky: an open menu locks the page's scroll, which un-sticks a bar and takes its menu off screen with it. */}
      <div className="-mx-4 mt-3 flex flex-wrap items-center gap-2 border-y px-4 py-2 md:-mx-6 md:px-6">
        <ChartTypeSelect store={store} className="w-auto min-w-[7.5rem] gap-3 sm:min-w-[9.5rem]" />
        <Popover>
          <PopoverTrigger asChild>
            <Button type="button" variant="outline" className="gap-2 px-3">
              <SlidersHorizontal className="size-4" aria-hidden="true" />
              <span className="sr-only sm:not-sr-only">{t`Afișare`}</span>
            </Button>
          </PopoverTrigger>
          <PopoverContent align="start" className="w-80 px-4 py-2">
            <DisplaySwitches store={store} group="plot" />
          </PopoverContent>
        </Popover>
        <div className="ml-auto">
          <ChartToolbar store={store} onCopyChart={() => void copyChart()} history={history} />
        </div>
      </div>
      <Notices chart={chart} data={data} className="pt-4" />
      <div className="-mx-4 md:-mx-6">
        <ChartFigure chart={chart} data={data} onAddSeries={addSeries} onAnnotationPositionChange={moveAnnotation} />
      </div>
      <div className="mt-2 border-t pt-2">
        <SeriesSection
          store={store}
          showFilters={filtersOpen}
          onToggleFilters={() => setFiltersOpen(!filtersOpen)}
          onDuplicate={duplicateSeries}
          onCopy={(seriesId) => void copySeries(seriesId)}
        />
      </div>
      <div className="mt-6 border-t pt-2">
        <AnnotationSection store={store} onCopy={(annotationId) => void copyAnnotation(annotationId)} />
      </div>
    </div>
  )
}

/** The way home, plain, as on the site's other pages. */
function WayHome() {
  return (
    <nav aria-label={t`Ești aici`} className="text-sm text-muted-foreground">
      <Link to="/" search={siteKeys as never} className="transition-colors hover:text-foreground">
        {t`Acasă`}
      </Link>
      <Separator />
      <Link to="/charts" className="transition-colors hover:text-foreground">
        {t`Grafice`}
      </Link>
      <Separator />
      <span className="text-foreground">{t`Grafic`}</span>
    </nav>
  )
}

function Separator() {
  return (
    <span aria-hidden="true" className="mx-2 text-muted-foreground/50">
      /
    </span>
  )
}

/** What the reader must know before trusting the picture: periods missing, data problems, and reads that can be retried. */
function Notices({ chart, data, className }: { readonly chart: Chart; readonly data: ChartViewData; readonly className?: string }) {
  const { isLoadingData, dataError, coverage, validation, canRetryInsData, retryInsData, isRetryingInsData, canRetryCompaniesData, retryCompaniesData, isRetryingCompaniesData } = data
  const hasMissingPeriods = !isLoadingData && coverage != null && [...coverage.values()].some((series) => series.missingPeriods?.length)
  const hasProblems = !isLoadingData && validation != null && (!validation.isValid || validation.warnings.length > 0)
  if (!hasMissingPeriods && !hasProblems && !canRetryInsData && !canRetryCompaniesData) return null
  return (
    <div className={cn('no-export flex flex-col items-start gap-3', className)}>
      {hasMissingPeriods ? <ChartCoverageNotice dataSeriesMap={coverage} /> : null}
      {hasProblems && validation ? (
        <div className="w-full">
          <ChartDataError
            validationResult={validation}
            seriesNames={new Map(chart.series.map((series) => [series.id, series.label]))}
            // After a failed read an empty series says nothing about its filters.
            filteredSeriesIds={dataError ? undefined : filteredSeriesIds(chart)}
          />
        </div>
      ) : null}
      {canRetryInsData ? (
        <Button type="button" variant="outline" disabled={isRetryingInsData} onClick={() => void retryInsData()}>
          {t`Retry INS data`}
        </Button>
      ) : null}
      {canRetryCompaniesData ? (
        <Button type="button" variant="outline" disabled={isRetryingCompaniesData} onClick={() => void retryCompaniesData()}>
          {t`Retry company data`}
        </Button>
      ) : null}
    </div>
  )
}
