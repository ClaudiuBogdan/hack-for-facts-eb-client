import type { MapSupportedSeries } from '@/schemas/advanced-map-analytics'
import { seriesLineage } from '../map/map-viewer-layers'
import type { MapViewerModel } from '../model/map-viewer-model'

/**
 * The title card's small meta line, from what the map already says: the active series' period and its unit, as
 * „2025 · RON". The period is the one the active series and the series it is made from share (a report period's year
 * or span, an INS period, a dataset's year); with none, or with several that differ, it is left out, as is a missing
 * unit. Nothing at all gives no line.
 */

function periodText(period: unknown): string | undefined {
  if (!period || typeof period !== 'object') return undefined
  const selection = (period as { selection?: { interval?: { start?: unknown; end?: unknown }; dates?: unknown } }).selection
  if (!selection) return undefined
  const { interval, dates } = selection
  if (interval && typeof interval.start === 'string' && typeof interval.end === 'string') {
    return interval.start === interval.end ? interval.start : `${interval.start}–${interval.end}`
  }
  if (Array.isArray(dates)) {
    const sorted = [...new Set(dates.filter((date): date is string => typeof date === 'string'))].sort()
    const first = sorted[0]
    const last = sorted[sorted.length - 1]
    if (first === undefined || last === undefined) return undefined
    return first === last ? first : `${first}–${last}`
  }
  return undefined
}

function periodOf(series: MapSupportedSeries): string | undefined {
  if (series.type === 'line-items-aggregated-yearly' || series.type === 'commitments-analytics') {
    return periodText((series as { filter?: { report_period?: unknown } }).filter?.report_period)
  }
  if (series.type === 'ins-series') return periodText((series as { period?: unknown }).period)
  if (series.type === 'geojson-dataset-series') {
    const { year } = series as { year?: unknown }
    return typeof year === 'number' ? String(year) : undefined
  }
  return undefined
}

/** A series' period, as the series it is made from share it; none when there is none or they disagree. */
export function seriesPeriodText(seriesId: string | undefined, allSeries: readonly MapSupportedSeries[]): string | undefined {
  const periods = [...new Set(seriesLineage(seriesId, allSeries).map(periodOf).filter((period): period is string => Boolean(period)))]
  return periods.length === 1 ? periods[0] : undefined
}

export function mapViewerTitleMeta(model: Pick<MapViewerModel, 'series' | 'activeSeriesId' | 'mapState'>): string | undefined {
  const period = seriesPeriodText(model.activeSeriesId, model.mapState.series)
  const unit = model.series.find((series) => series.id === model.activeSeriesId)?.unit?.trim() || undefined
  const parts = [period, unit].filter((part): part is string => Boolean(part))
  return parts.length > 0 ? parts.join(' · ') : undefined
}
