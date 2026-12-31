import { t } from '@lingui/core/macro'
import type { MapBaseSeries, MapSupportedSeries } from '@/schemas/advanced-map-analytics'
import { seriesLineage } from '../map/map-viewer-layers'
import type { MapViewerModel } from './map-viewer-model'
import { warningText } from './map-viewer-warnings'

/**
 * What the source line and the „About this map" dialog say: the sources the active series reads, and the map's
 * caveats (its warnings, once each).
 */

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
 * The warnings of the active series and of the series it is made from, and those of the map's filters, which decide
 * what every series shows, whichever series they read. Those tied to one UAT are named once per code as well: the
 * library keeps only the first few per code, so the rest of the UATs they concern are covered here (each UAT's own are
 * also in its details).
 */
function mapWideNotes(model: MapViewerModel, lineageIds: ReadonlySet<string | undefined>): string[] {
  const relevant = model.warnings.filter((warning) => !warning.seriesId || lineageIds.has(warning.seriesId) || warning.type.startsWith('value_filter_'))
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

/** „Source: … · Transparenta.eu" for a series: the sources it reads, and those of the series it is made from. */
export function seriesSourceText(seriesId: string | undefined, allSeries: readonly MapSupportedSeries[]): string {
  const sources = [...new Set(seriesLineage(seriesId, allSeries).filter(isBaseSeries).map((series) => sourceNameOf(series.type)))].join(', ')
  return sources ? t`Source: ${sources} · Transparenta.eu` : 'Transparenta.eu'
}

/** „Source: … · Transparenta.eu" and the map-wide notes. */
export function mapViewerSource(model: MapViewerModel): { readonly text: string; readonly notes: readonly string[] } {
  const lineage = seriesLineage(model.activeSeriesId, model.mapState.series)
  return {
    text: seriesSourceText(model.activeSeriesId, model.mapState.series),
    notes: mapWideNotes(model, new Set([model.activeSeriesId, ...lineage.map((series) => series.id)])),
  }
}
