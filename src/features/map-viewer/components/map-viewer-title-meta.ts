import type { MapViewerModel } from '../model/map-viewer-model'
import { seriesPeriodText } from '../model/map-viewer-series-period'

/**
 * The title card's small meta line, from what the map already says: the active series' period and its unit, as
 * „2025 · RON". The period is the one the active series and the series it is made from share (a report period's year
 * or span, an INS period, a dataset's year); with none, or with several that differ, it is left out, as is a missing
 * unit. Nothing at all gives no line.
 */

export function mapViewerTitleMeta(model: Pick<MapViewerModel, 'series' | 'activeSeriesId' | 'mapState'>): string | undefined {
  const period = seriesPeriodText(model.activeSeriesId, model.mapState.series)
  const unit = model.series.find((series) => series.id === model.activeSeriesId)?.unit?.trim() || undefined
  const parts = [period, unit].filter((part): part is string => Boolean(part))
  return parts.length > 0 ? parts.join(' · ') : undefined
}
