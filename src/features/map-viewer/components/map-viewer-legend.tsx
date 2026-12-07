import { t } from '@lingui/core/macro'
import { Info } from 'lucide-react'
import { formatAdvancedMapAnalyticsSeriesValue } from '@/components/maps/advanced-map-analytics/advanced-map-analytics-formatting'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { cn } from '@/lib/utils'
import type { MapBaseSeries, MapSupportedSeries } from '@/schemas/advanced-map-analytics'
import { buildLegendScale, noDataColorOf, noDataTextOf, seriesLineage, warningText } from '../map/map-viewer-layers'
import type { MapViewerModel } from '../model/map-viewer-model'

/**
 * The map's legend (its classes or gradient, and the no-data colour), the source line under the map, and the one
 * marker that holds the caveats: notes stay closed until asked for, never a wall of alerts.
 */

/** Caveats behind one marker: an „i", the word and their count; the list opens on demand. */
export function MapViewerNotesMarker({ notes, className }: Readonly<{ notes: readonly string[]; className?: string }>) {
  if (notes.length === 0) return null
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={cn(
            'inline-flex h-6 shrink-0 items-center gap-1 rounded-md px-1.5 text-xs text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring',
            className,
          )}
        >
          <Info className="size-3.5" aria-hidden="true" />
          <span>{t`Notes`}</span>
          <span className="tabular-nums">{notes.length}</span>
        </button>
      </PopoverTrigger>
      <PopoverContent side="top" align="start" collisionPadding={12} className="w-80 max-w-[calc(100vw-1.5rem)] p-3">
        <ul className="max-h-64 space-y-2 overflow-y-auto overscroll-contain text-xs leading-relaxed text-muted-foreground">
          {notes.map((note) => (
            <li key={note} className="break-words">
              {note}
            </li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  )
}

function Swatch({ color }: Readonly<{ color: string }>) {
  return <span className="h-2.5 w-4 shrink-0 rounded-[2px] border border-foreground/10" style={{ background: color }} aria-hidden="true" />
}

export interface MapViewerLegendProps {
  readonly model: MapViewerModel
  /** Below `md`, the classes in a wrapped row rather than a list: the compact legend under a phone's map. */
  readonly rowBelowMd?: boolean
  readonly className?: string
}

export function MapViewerLegend({ model, rowBelowMd = false, className }: Readonly<MapViewerLegendProps>) {
  const activeSeries = model.series.find((series) => series.id === model.activeSeriesId)
  // The series' label, as the picker and the table's column name it: a bins preset's own title may be another series'.
  const title = activeSeries?.label
  const ready = model.status === 'ready'
  // Nothing is classed, and nothing called missing, until the values are in.
  const scale = ready
    ? buildLegendScale({ valuesBySiruta: model.valuesBySiruta, groupAggregates: model.groupAggregates, activeGroupWorkspace: model.activeGroupWorkspace, bins: model.bins })
    : { kind: 'none' as const }

  return (
    <section aria-label={t`Legend`} className={cn('text-foreground', className)} data-legend="map-viewer">
      {title ? <p className="text-sm font-medium leading-tight">{title}</p> : null}
      {scale.kind === 'classes' ? (
        <ul className={cn('mt-2', rowBelowMd ? 'flex flex-wrap gap-x-3 gap-y-1 md:block md:space-y-1' : 'space-y-1')}>
          {scale.classes.map((entry) => (
            <li key={entry.id} className="flex items-center gap-2 text-xs">
              <Swatch color={entry.color} />
              <span className="min-w-0 break-words">{entry.label}</span>
            </li>
          ))}
        </ul>
      ) : null}
      {scale.kind === 'gradient' ? (
        <div className="mt-2 max-w-72">
          <div className="h-2.5 rounded-[2px]" style={{ background: `linear-gradient(to right, ${scale.colors.join(', ')})` }} aria-hidden="true" />
          <div className="mt-1 flex justify-between gap-3 text-xs tabular-nums">
            <span>{formatAdvancedMapAnalyticsSeriesValue(scale.min, activeSeries?.unit)}</span>
            <span>{formatAdvancedMapAnalyticsSeriesValue(scale.max, activeSeries?.unit)}</span>
          </div>
        </div>
      ) : null}
      {ready ? (
        <p className="mt-1.5 flex items-center gap-2 text-xs text-muted-foreground">
          <Swatch color={noDataColorOf(model.bins)} />
          {noDataTextOf(model.bins)}
        </p>
      ) : null}
    </section>
  )
}

function sourceNameOf(type: MapBaseSeries['type']): string {
  switch (type) {
    case 'line-items-aggregated-yearly':
      return t`Execution analytics`
    case 'commitments-analytics':
      return t`Commitments analytics`
    case 'ins-series':
      return t`INS series`
    case 'geojson-dataset-series':
      return t`Population`
    case 'uploaded-map-dataset':
      return t`Uploaded dataset`
  }
}

const isBaseSeries = (series: MapSupportedSeries): series is MapBaseSeries => series.type !== 'map-grouped-value-series' && series.type !== 'aggregated-series-calculation'

/**
 * The warnings of the active series and of the series it is made from. Those tied to one UAT are named once per code
 * as well: the library keeps only the first few per code, so the rest of the UATs they concern are covered here
 * (each UAT's own are also in its details).
 */
function mapWideNotes(model: MapViewerModel, lineageIds: ReadonlySet<string | undefined>): string[] {
  const relevant = model.warnings.filter((warning) => !warning.seriesId || lineageIds.has(warning.seriesId))
  const perUatCodes = new Set<string>()
  const notes: (string | null)[] = []
  for (const warning of relevant) {
    if (warning.sirutaCode) {
      if (perUatCodes.has(warning.type)) continue
      perUatCodes.add(warning.type)
    }
    notes.push(warningText(warning))
  }
  return [...new Set(notes.filter((note): note is string => note !== null))]
}

/** „Sursa: … · Transparenta.eu", from the sources the active series reads, and the map's caveats behind one marker. */
export function MapViewerSourceLine({ model, className }: Readonly<{ model: MapViewerModel; className?: string }>) {
  const lineage = seriesLineage(model.activeSeriesId, model.mapState.series)
  const sources = [...new Set(lineage.filter(isBaseSeries).map((series) => sourceNameOf(series.type)))].join(', ')
  return (
    <div className={cn('flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground', className)} data-source-line>
      <span>{sources ? t`Source: ${sources} · Transparenta.eu` : 'Transparenta.eu'}</span>
      <MapViewerNotesMarker notes={mapWideNotes(model, new Set([model.activeSeriesId, ...lineage.map((series) => series.id)]))} />
    </div>
  )
}
