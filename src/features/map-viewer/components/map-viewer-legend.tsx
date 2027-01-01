import { useMemo } from 'react'
import { t } from '@lingui/core/macro'
import { Info } from 'lucide-react'
import { formatAdvancedMapAnalyticsSeriesValue } from '@/components/maps/advanced-map-analytics/advanced-map-analytics-formatting'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import type { AdvancedMapAnalyticsBin } from '@/schemas/advanced-map-analytics'
import { cn, getUserLocale } from '@/lib/utils'
import { type MapViewerLegendScale, buildLegendScale, noDataColorOf, noDataTextOf } from '../map/map-viewer-layers'
import { isActiveSeriesRefused, modelColouringGroupWorkspace, type MapViewerModel } from '../model/map-viewer-model'
import { mapViewerSource } from '../model/map-viewer-source'

/**
 * The map's legend (its classes or gradient, and the no-data colour), the source line under the map, and the one
 * marker that holds the caveats: notes stay closed until asked for, never a wall of alerts.
 */

const MARKER =
  'inline-flex h-6 shrink-0 items-center gap-1 rounded-md px-1.5 text-xs text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring'

/**
 * Caveats behind one marker: an „i", the word and their count; the list opens on demand, in a popover, or wherever
 * `onOpen` shows it.
 */
export function MapViewerNotesMarker({ notes, onOpen, className }: Readonly<{ notes: readonly string[]; onOpen?: (opener: HTMLElement) => void; className?: string }>) {
  if (notes.length === 0) return null
  const content = (
    <>
      <Info className="size-3.5" aria-hidden="true" />
      <span>{t`Notes`}</span>
      <span className="tabular-nums">{notes.length}</span>
    </>
  )
  if (onOpen) {
    return (
      <button type="button" aria-haspopup="dialog" onClick={(event) => onOpen(event.currentTarget)} className={cn(MARKER, className)}>
        {content}
      </button>
    )
  }
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button type="button" className={cn(MARKER, className)}>
          {content}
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

/** A legend swatch's look, without its size (the details' no-data mark reuses it). */
export const LEGEND_SWATCH = 'shrink-0 rounded-[2px] border border-foreground/10'

function Swatch({ color }: Readonly<{ color: string }>) {
  return <span className={cn('h-2.5 w-4', LEGEND_SWATCH)} style={{ background: color }} aria-hidden="true" />
}

// Keep the ramp legible even when a single outlier is orders of magnitude beyond the colour limits.
function GradientBar({ scale, unit }: { readonly scale: Extract<MapViewerLegendScale, { kind: 'gradient' }>; readonly unit?: string }) {
  const { colors, dataRange, min, max } = scale
  return (
    <div className="flex h-2.5 gap-px overflow-hidden rounded-[2px]">
      {min !== dataRange.min ? <span className="w-[8%]" style={{ backgroundColor: colors[0] }} title={`≤ ${formatAdvancedMapAnalyticsSeriesValue(min, unit)}`} /> : null}
      <div className="flex-1" style={{ background: colors.length > 1 ? `linear-gradient(to right, ${colors.join(', ')})` : colors[0] }} aria-hidden="true" />
      {max !== dataRange.max ? <span className="w-[8%]" style={{ backgroundColor: colors[colors.length - 1] }} title={`≥ ${formatAdvancedMapAnalyticsSeriesValue(max, unit)}`} /> : null}
    </div>
  )
}

export interface MapViewerLegendProps {
  readonly model: MapViewerModel
  /** Below `md`, the classes in a wrapped row rather than a list: the compact legend under a phone's map. */
  readonly rowBelowMd?: boolean
  readonly titleClassName?: string
  readonly className?: string
}

// The palette's composed label may already repeat a user-entered interval.
// Use the actual classification bounds, keeping descriptive titles alongside them.
function rangeLabel(bin: AdvancedMapAnalyticsBin, showTitle: boolean, unit?: string) {
  const suffix = unit === '%' ? '%' : unit ? ` ${unit}` : ''
  const format = (n: number) => n.toLocaleString(getUserLocale(), { maximumSignificantDigits: 15 }) + suffix
  const range = bin.max === null ? `≥${format(bin.min)}` : `${format(bin.min)} – <${format(bin.max)}`
  const title = bin.label.trim()
  const compact = (unit ? title.split(unit).join('') : title).replace(/\s/g, '')
  const numericRange = /^(?:[<>]=?|[≥≤])?-?\d[\d.,%]*(?:[-–—](?:<=?|≤)?-?\d[\d.,%]*|\+)?$/.test(compact) && /[<>≥≤–—+]|\d-/.test(compact)
  return showTitle && title && !numericRange && !/^Label \d+$/.test(title) ? `${title} — ${range}` : range
}

export function MapViewerLegend({ model, rowBelowMd = false, titleClassName, className }: Readonly<MapViewerLegendProps>) {
  const activeSeries = model.series.find((series) => series.id === model.activeSeriesId)
  // The series' label, as the picker and the table's column name it: a bins preset's own title may be another series'.
  const title = activeSeries?.label
  const ready = model.status === 'ready'
  // With no active series nothing is classed and nothing is missing: the map says so rather than "No data".
  const noSeries = model.activeSeriesId === undefined
  // The colouring set is the model's own set object (or none), so it is stable between renders.
  const colouring = modelColouringGroupWorkspace(model)
  const { valuesBySiruta, groupAggregates, bins } = model
  const config = bins.activeBinsPreset?.config
  // Nothing is classed, and nothing called missing, until the values are in. Memoised: the range sorts every value, and
  // a selection or the settings panel re-renders the legend.
  const scale = useMemo(
    () => (ready && !noSeries ? buildLegendScale({ valuesBySiruta, groupAggregates, activeGroupWorkspace: colouring, bins }) : { kind: 'none' as const }),
    [ready, noSeries, valuesBySiruta, groupAggregates, colouring, bins],
  )

  return (
    <section aria-label={t`Legend`} className={cn('text-foreground', className)} data-legend="map-viewer">
      {title ? <p className={cn('text-sm font-medium leading-tight', titleClassName)}>{title}</p> : null}
      {scale.kind === 'classes' ? (
        <ul className={cn('mt-2', rowBelowMd ? 'flex flex-wrap gap-x-3 gap-y-1 md:block md:space-y-1' : 'space-y-1')}>
          {scale.classes.map((entry) => {
            const bin = config?.bins.find((candidate) => candidate.id === entry.id)
            return (
              <li key={entry.id} className="flex items-center gap-2 text-xs">
                <Swatch color={entry.color} />
                <span className="min-w-0 break-words">{bin ? rangeLabel(bin, config?.showBinLabelOnLegend !== false, activeSeries?.unit) : entry.label}</span>
              </li>
            )
          })}
        </ul>
      ) : null}
      {scale.kind === 'gradient' ? (
        <div className="mt-2 max-w-72">
          <GradientBar scale={scale} unit={activeSeries?.unit} />
          <div className="mt-1 flex justify-between gap-3 text-xs tabular-nums">
            <span>{formatAdvancedMapAnalyticsSeriesValue(scale.dataRange.min, activeSeries?.unit)}</span>
            <span>{formatAdvancedMapAnalyticsSeriesValue(scale.dataRange.max, activeSeries?.unit)}</span>
          </div>
        </div>
      ) : null}
      {ready && noSeries ? <p className="text-xs text-muted-foreground">{t`No active series`}</p> : null}
      {ready && !noSeries ? (
        <p className="mt-1.5 flex items-center gap-2 text-xs text-muted-foreground">
          <Swatch color={noDataColorOf(model.bins)} />
          {isActiveSeriesRefused(model) ? t`Serie indisponibilă` : noDataTextOf(model.bins)}
        </p>
      ) : null}
    </section>
  )
}

/**
 * „Sursa: … · Transparenta.eu", from the sources the active series reads, and the map's caveats behind one marker. With
 * `onNotes`, the marker opens the page's own view of them (the „About this map" dialog) rather than its popover.
 */
export function MapViewerSourceLine({
  model,
  onNotes,
  className,
}: Readonly<{ model: MapViewerModel; onNotes?: (opener: HTMLElement) => void; className?: string }>) {
  const { text, notes } = mapViewerSource(model)
  return (
    <div className={cn('flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground', className)} data-source-line>
      <span>{text}</span>
      <MapViewerNotesMarker notes={notes} onOpen={onNotes} />
    </div>
  )
}
