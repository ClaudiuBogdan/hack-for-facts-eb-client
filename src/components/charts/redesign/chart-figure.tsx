import { useId, type ReactNode } from 'react'
import { AlertCircle, Loader2 } from 'lucide-react'
import { t } from '@lingui/core/macro'
import { useLingui } from '@lingui/react'
import { Trans } from '@lingui/react/macro'
import type { Chart, Series } from '@/schemas/charts'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { getSiteUrl } from '@/config/env'
import { shareableUrl } from '@/lib/shareable-url'
import { POPULATION_METHODOLOGY, POPULATION_SOURCE_URL } from '@/lib/population-methodology'
import { cn } from '@/lib/utils'
import { chartSources, INS_TEMPO_URL } from '../chart-sources'
import { ChartStyleContext } from '../components/chart-renderer/chart-style'
import { ChartRenderer } from '../components/chart-renderer/components/ChartRenderer'
import type { AnnotationPositionChange } from '../components/chart-renderer/components/interfaces'
import { CHART_EXPORT_TARGET_ID } from './use-share-chart'
import { useElementHeight } from './use-element-height'
import type { ChartViewData } from './use-chart-view-data'

interface ChartFigureProps {
  readonly chart: Chart
  readonly data: ChartViewData
  readonly onAddSeries: () => void
  readonly onAnnotationPositionChange: (change: AnnotationPositionChange) => void
  readonly className?: string
}

/**
 * The chart as a figure: its title and description, the plot, the population note and the source line.
 * This element is what the image export captures, so everything a reader needs to trust the picture is inside it.
 */
export function ChartFigure({ chart, data, onAddSeries, onAnnotationPositionChange, className }: ChartFigureProps) {
  const titleId = useId()
  const [plotRef, plotHeight] = useElementHeight<HTMLDivElement>(400)
  const { dataSeriesMap, isLoadingData, dataError } = data
  const hasBudgetSeries = chart.series.some((series) => series.type === 'line-items-aggregated-yearly')

  const plot = (() => {
    if (chart.series.length === 0) {
      return (
        <Message title={t`No Data Series`} detail={t`Add a series to visualize your data.`}>
          <Button onClick={onAddSeries} className="no-export mt-1">
            <Trans>Add Data Series</Trans>
          </Button>
        </Message>
      )
    }
    if (isLoadingData) {
      return (
        <Message title={t`Loading chart data...`} role="status">
          <Loader2 className="order-first size-5 animate-spin text-muted-foreground motion-reduce:animate-none" aria-hidden="true" />
        </Message>
      )
    }
    if (dataError) {
      return (
        <Message title={t`Error Loading Chart Data`} detail={dataError.message} role="alert">
          <AlertCircle className="order-first size-5 text-destructive" aria-hidden="true" />
        </Message>
      )
    }
    if (!dataSeriesMap || dataSeriesMap.size === 0) {
      return <Message title={t`No Data Available`} detail={t`Check your series filters and try again.`} />
    }
    return (
      // The redesign's chart look; every other page keeps the classic one.
      <ChartStyleContext.Provider value="refined">
        <ChartRenderer
          chart={chart}
          dataMap={dataSeriesMap}
          timeSeriesData={data.timeSeriesData}
          aggregatedData={data.aggregatedData}
          unitMap={data.unitMap}
          height={plotHeight}
          onAnnotationPositionChange={onAnnotationPositionChange}
          ariaLabelledBy={titleId}
        />
      </ChartStyleContext.Provider>
    )
  })()

  return (
    <figure id={CHART_EXPORT_TARGET_ID} className={cn('flex min-w-0 flex-col bg-background', className)}>
      <figcaption className="px-4 pt-5 md:px-6">
        <h1 id={titleId} className="text-balance text-xl font-semibold tracking-tight md:text-2xl">
          {chart.title || t`Untitled Chart`}
        </h1>
        {chart.description ? <p className="mt-1.5 max-w-[76ch] text-pretty text-sm text-muted-foreground">{chart.description}</p> : null}
      </figcaption>
      {/* The plot is laid out by this box and drawn inside it at the box's measured height. */}
      <div ref={plotRef} className={cn('relative mt-4 h-[clamp(320px,56vh,540px)]', chart.config.chartType === 'sankey-aggr' && 'min-h-[400px]')}>
        <div className="absolute inset-0 flex items-center justify-center px-1 md:px-3">{plot}</div>
      </div>
      <SourceLine series={chart.series} populationNote={hasBudgetSeries} />
      {hasBudgetSeries ? <ExportedPopulationNote /> : null}
    </figure>
  )
}

function Message({ title, detail, role, children }: { readonly title: string; readonly detail?: string; readonly role?: 'status' | 'alert'; readonly children?: ReactNode }) {
  return (
    <div role={role} className="flex max-w-sm flex-col items-center gap-2 px-4 text-center">
      <p className="text-sm font-medium">{title}</p>
      {detail ? <p className="text-sm text-muted-foreground">{detail}</p> : null}
      {children}
    </div>
  )
}

/**
 * Who made the picture and whose data it shows. The link is the page's address, which carries the whole chart,
 * so an exported image leads back to the chart as it was drawn. Budget data cites the Ministry of Finance's
 * budget site, INS series INS Tempo; company figures name their publishers, unlinked (no single file holds them).
 * Own data and constants name no publisher.
 */
function SourceLine({ series, populationNote }: { readonly series: Series[]; readonly populationNote: boolean }) {
  const address = typeof window !== 'undefined' ? shareableUrl(window.location.href) : getSiteUrl()
  const sources = chartSources(series)
  const budget = (
    <a href="https://mfinante.gov.ro/transparenta-bugetara" target="_blank" rel="noopener noreferrer" className="hover:text-foreground">
      <Trans>Source: </Trans>
      <span className="font-medium text-foreground">Ministerul Finanțelor</span>
    </a>
  )
  const ins = (
    <a href={INS_TEMPO_URL} target="_blank" rel="noopener noreferrer" className="hover:text-foreground">
      <Trans>Source: </Trans>
      <span className="font-medium text-foreground">INS Tempo</span>
    </a>
  )
  return (
    <p className="flex flex-wrap items-baseline gap-x-5 gap-y-1 px-4 pb-4 pt-2 text-xs text-muted-foreground md:px-6">
      {sources.companies ? (
        <span className="max-w-[76ch]">{t`Surse: registrul ONRC, declarațiile fiscale ANAF, situațiile financiare depuse la Ministerul Finanțelor (2008–2018) și la ANAF (2019 încoace)`}</span>
      ) : null}
      {sources.budget ? budget : null}
      {sources.ins ? ins : null}
      {populationNote ? <PopulationNote /> : null}
      <a href={address} target="_blank" rel="noopener noreferrer" id="chart-footer-link" className="font-medium text-foreground">
        Transparenta.eu
      </a>
    </p>
  )
}

/**
 * The methodology in full, for the exported image only: on the page it is one marker with the text a click away, but
 * an image cannot be clicked, so the image carries the text and its source.
 */
function ExportedPopulationNote() {
  const { i18n } = useLingui()
  return (
    <p className="hidden max-w-[76ch] px-4 pb-4 text-xs text-muted-foreground md:px-6 [[data-exporting]_&]:block">
      {i18n._(POPULATION_METHODOLOGY)} INS: {POPULATION_SOURCE_URL}
    </p>
  )
}

/**
 * The population methodology (it applies to every per-person figure from budget data), as one marker on the source
 * line with the full text a click away. The exported image also carries the full text (`ExportedPopulationNote`).
 */
function PopulationNote() {
  const { i18n } = useLingui()
  return (
    <Popover>
      <PopoverTrigger className="rounded-sm underline decoration-dotted underline-offset-4 hover:text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring">
        {t`Metodologia populației`}
      </PopoverTrigger>
      <PopoverContent align="start" className="w-80 text-xs leading-relaxed text-muted-foreground" role="note">
        {i18n._(POPULATION_METHODOLOGY)}{' '}
        <a className="underline hover:text-foreground" href={POPULATION_SOURCE_URL} target="_blank" rel="noopener noreferrer">
          INS
        </a>
      </PopoverContent>
    </Popover>
  )
}
