import { lazy, Suspense, useMemo } from 'react'
import { t } from '@lingui/core/macro'
import { resolveSeriesDisplayUnit } from '@/components/maps/advanced-map-analytics/advanced-map-analytics-series-utils'
import { Skeleton } from '@/components/ui/skeleton'
import { useMapViewerUatNames } from '../components/map-viewer-table'
import type { MapViewerModel } from '../model/map-viewer-model'

/**
 * The public page's third view, Analysis, as today's page has it: the editor's read-only analysis widgets
 * (`AdvancedMapAnalyticsAnalyticsView`), loaded only when the view is opened. It reads the model's values, from the
 * page's one series-data call: it never asks for values again. Like today's page it gets every published series with
 * its unit, not only those the reader may choose: a widget saved against another set's series charts that series.
 */

const AnalyticsView = lazy(() =>
  import('@/components/maps/advanced-map-analytics/advanced-map-analytics-analytics-view').then((module) => ({ default: module.AdvancedMapAnalyticsAnalyticsView })),
)

/** Read-only: the widgets' own controls change nothing. */
const IGNORE = (): void => {}

function AnalysisSkeleton() {
  return (
    <div role="status" aria-label={t`Loading…`} className="grid gap-4 md:grid-cols-2">
      {Array.from({ length: 4 }, (_, index) => (
        <Skeleton key={index} className="h-56 w-full" />
      ))}
    </div>
  )
}

export function MapViewerAnalysis({ model }: Readonly<{ model: MapViewerModel }>) {
  const names = useMapViewerUatNames(model.mapViewType)
  const series = model.mapState.series
  const unitsBySeriesId = model.tableData.unitsBySeriesId
  const units = useMemo(() => {
    const known = new Map(unitsBySeriesId ?? [])
    return new Map(series.map((entry) => [entry.id, resolveSeriesDisplayUnit(entry, known)]))
  }, [series, unitsBySeriesId])
  // The skeleton only while something is on its way: a failed request is the page's to say (with a retry).
  if (model.status === 'error' || model.status === 'unavailable') return null
  if (model.status !== 'ready' || !names.ready) return <AnalysisSkeleton />
  return (
    <Suspense fallback={<AnalysisSkeleton />}>
      <AnalyticsView
        widgets={model.mapState.analyticsWidgets}
        series={series}
        activeSeriesId={model.activeSeriesId}
        valuesBySeriesId={model.tableData.valuesBySeriesId}
        domainsBySeriesId={model.tableData.domainsBySeriesId}
        unitsBySeriesId={units}
        uatMetadataBySirutaCode={names.metadata}
        readOnly
        onToggleWidgetEnabled={IGNORE}
        onReorderWidgets={IGNORE}
        onUpdateWidget={IGNORE}
      />
    </Suspense>
  )
}
