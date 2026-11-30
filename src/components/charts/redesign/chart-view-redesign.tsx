import { Link } from '@tanstack/react-router'
import { SlidersHorizontal } from 'lucide-react'
import { t } from '@lingui/core/macro'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { usePersistedState } from '@/lib/hooks/usePersistedState'
import { cn } from '@/lib/utils'
import { ChartCoverageNotice } from '../components/chart-coverage-notice'
import { ChartDataError } from '../components/ChartDataError'
import type { AnnotationPositionChange } from '../components/chart-renderer/components/interfaces'
import { useChartStore } from '../hooks/useChartStore'
import { useCopyPasteChart } from '../hooks/useCopyPaste'
import { useCopyPasteAnnotations } from '../hooks/useCopyPasteAnnotations'
import { AnnotationSection } from './annotation-section'
import { ChartFigure } from './chart-figure'
import { ChartToolbar, type ChartHistoryControls } from './chart-toolbar'
import { ChartTypeSelect, DisplaySwitches } from './display-settings'
import { SectionHead } from './row-parts'
import { SERIES_FILTERS_OPEN_KEY, SeriesFilters } from './series-filters'
import { SeriesSection } from './series-section'
import { useChartViewData, type ChartViewData } from './use-chart-view-data'

interface ChartViewRedesignProps {
  /** A: the chart beside a rail of its controls, filling the window. B: the chart as a document, controls in a bar and tables. */
  readonly design: 'a' | 'b'
  /** The page's one undo history: the buttons act on the same steps as Ctrl+Z and Ctrl+Shift+Z. */
  readonly history: ChartHistoryControls
}

/** The address's keys that are the site's, not this page's (`lang`): all the way home carries. */
const siteKeys = (previous: Record<string, unknown>): Record<string, unknown> => (typeof previous.lang === 'string' ? { lang: previous.lang } : {})

/**
 * The chart page under review, in two layouts over the same parts. Both keep everything today's page does: the
 * same store actions, the same address, the same clipboard and keyboard behaviour, the same export target.
 */
export function ChartViewRedesign({ design, history }: ChartViewRedesignProps) {
  const store = useChartStore()
  const { chart, addSeries, updateAnnotation, goToSeriesConfig } = store
  const data = useChartViewData(chart)
  // Each of these listens for a paste on the whole page, so each is mounted once, here.
  const { duplicateSeries, copySeries, copyChart } = useCopyPasteChart(data.dataSeriesMap)
  const { copyAnnotation } = useCopyPasteAnnotations()
  const [filtersOpen, setFiltersOpen] = usePersistedState(SERIES_FILTERS_OPEN_KEY, false)

  const moveAnnotation = (change: AnnotationPositionChange) => updateAnnotation(change.annotationId, (previous) => ({ ...previous, ...change.position }))

  const toolbar = <ChartToolbar store={store} onCopyChart={() => void copyChart()} history={history} />
  const figure = <ChartFigure chart={chart} data={data} onAddSeries={addSeries} onAnnotationPositionChange={moveAnnotation} fill={design === 'a'} />
  const series = (layout: 'rail' | 'table') => (
    <SeriesSection
      store={store}
      layout={layout}
      showFilters={filtersOpen}
      onToggleFilters={() => setFiltersOpen(!filtersOpen)}
      onDuplicate={duplicateSeries}
      onCopy={(seriesId) => void copySeries(seriesId)}
    />
  )
  const annotations = (layout: 'rail' | 'table') => <AnnotationSection store={store} layout={layout} onCopy={(annotationId) => void copyAnnotation(annotationId)} />

  if (design === 'a') {
    return (
      // The chart and its rail fill the window from `lg`; below it the page reads top to bottom, chart first.
      <div className="flex flex-col [font-feature-settings:'ss03'] lg:h-dvh" data-charts-design="a">
        <header className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b px-4 py-2.5 sm:pr-20 md:pl-6">
          <WayHome />
          <div className="ml-auto">{toolbar}</div>
        </header>
        <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
          <div className="order-2 border-t lg:order-1 lg:w-[21.5rem] lg:shrink-0 lg:overflow-y-auto lg:border-r lg:border-t-0">
            <div className="border-b px-4 pb-3 pt-2">{series('rail')}</div>
            <section className="border-b px-4 pb-3 pt-2" aria-label={t`Afișare`}>
              <SectionHead title={t`Afișare`} />
              <ChartTypeSelect store={store} className="mb-1.5 mt-0.5" />
              <DisplaySwitches store={store} group="plot" />
            </section>
            <div className="px-4 pb-6 pt-2 lg:pb-20">{annotations('rail')}</div>
          </div>
          {/* The right gutter from `sm` is where the site's floating buttons sit. */}
          <div className="order-1 flex min-w-0 flex-1 flex-col sm:pr-[4.5rem] lg:order-2 lg:overflow-y-auto">
            <Notices data={data} className="px-4 pt-4 md:px-6" />
            {figure}
            <SeriesFilters chart={chart} open={filtersOpen} onOpenChange={setFiltersOpen} onEditSeries={goToSeriesConfig} />
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-5xl px-4 pb-20 pt-5 [font-feature-settings:'ss03'] md:px-6" data-charts-design="b">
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
        <div className="ml-auto">{toolbar}</div>
      </div>
      <Notices data={data} className="pt-4" />
      <div className="-mx-4 md:-mx-6">{figure}</div>
      <div className="mt-2 border-t pt-2">{series('table')}</div>
      <div className="mt-6 border-t pt-2">{annotations('table')}</div>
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
function Notices({ data, className }: { readonly data: ChartViewData; readonly className?: string }) {
  const { isLoadingData, dataSeriesMap, validation, canRetryInsData, retryInsData, isRetryingInsData, canRetryCompaniesData, retryCompaniesData, isRetryingCompaniesData } = data
  const hasMissingPeriods = !isLoadingData && dataSeriesMap != null && [...dataSeriesMap.values()].some((series) => series.missingPeriods?.length)
  const hasProblems = !isLoadingData && validation != null && (!validation.isValid || validation.warnings.length > 0)
  if (!hasMissingPeriods && !hasProblems && !canRetryInsData && !canRetryCompaniesData) return null
  return (
    <div className={cn('no-export flex flex-col items-start gap-3', className)}>
      {hasMissingPeriods ? <ChartCoverageNotice dataSeriesMap={dataSeriesMap} /> : null}
      {hasProblems && validation ? (
        <div className="w-full">
          <ChartDataError validationResult={validation} />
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
