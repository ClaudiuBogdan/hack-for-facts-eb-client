import { lazy, Suspense, useMemo } from 'react'
import { t } from '@lingui/core/macro'
import { Skeleton } from '@/components/ui/skeleton'
import { useMapViewerUatNames } from '../components/map-viewer-table'
import type { MapViewerModel } from '../model/map-viewer-model'

/**
 * The public page's third view, Analysis, as today's page has it: the editor's read-only analysis widgets
 * (`AdvancedMapAnalyticsAnalyticsView`), loaded only when the view is opened. It reads the model's values, from the
 * page's one series-data call: it never asks for values again.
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
  const series = useMemo(() => model.series.map((entry) => entry.definition), [model.series])
  const units = useMemo(() => new Map(model.series.map((entry) => [entry.id, entry.unit])), [model.series])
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
