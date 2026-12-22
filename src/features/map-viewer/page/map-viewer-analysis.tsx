import { t } from '@lingui/core/macro'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { MapAnalysisReport, type MapAnalysisReader, type MapAnalysisShowTarget } from '@/features/map-analysis/components/map-analysis-report'
import { useMapViewerUatNames } from '../components/map-viewer-table'
import { useMapAnalysisInput } from '../model/map-analysis-input'
import type { MapViewerModel } from '../model/map-viewer-model'

/**
 * The public page's third view, Analysis: the report (`MapAnalysisReport`) on the model's active series, which the page
 * has made the analysed one (`resolveAnalysisSeriesId`). It reads the model's values, from the page's one series-data
 * call: it never asks for values again.
 */

export interface MapViewerAnalysisProps {
  readonly model: MapViewerModel
  /** The reader's choices from the address; `seriesId` is the model's active series. */
  readonly reader: MapAnalysisReader
  readonly onReaderChange: (next: Partial<MapAnalysisReader>) => void
  readonly onShowOnMap: (target: MapAnalysisShowTarget) => void
}

function AnalysisSkeleton() {
  return (
    <div role="status" aria-label={t`Loading…`} className="w-full max-w-5xl space-y-4 py-2 md:py-4">
      <Skeleton className="h-10 w-2/3" />
      <Skeleton className="h-56 w-full" />
      <Skeleton className="h-40 w-full" />
    </div>
  )
}

export function MapViewerAnalysis({ model, reader, onReaderChange, onShowOnMap }: Readonly<MapViewerAnalysisProps>) {
  const names = useMapViewerUatNames(model.mapViewType)
  const input = useMapAnalysisInput(model, names.metadata)
  // The skeleton only while something is on its way: a failed request is the page's to say (with a retry).
  if (model.status === 'error' || model.status === 'unavailable') return null
  if (model.status !== 'ready') return <AnalysisSkeleton />
  if (names.failed) {
    return (
      <div className="grid place-items-center gap-3 py-12 text-center md:max-w-5xl">
        <p role="alert" className="text-sm">{t`We couldn't load the map boundaries for this analysis.`}</p>
        <Button type="button" variant="outline" size="sm" onClick={names.retry}>
          {t`Try again`}
        </Button>
      </div>
    )
  }
  if (!names.ready) return <AnalysisSkeleton />
  return <MapAnalysisReport input={input} settings={model.mapState.analysisReport} reader={reader} onReaderChange={onReaderChange} onShowOnMap={onShowOnMap} className="py-2 md:py-4" />
}
