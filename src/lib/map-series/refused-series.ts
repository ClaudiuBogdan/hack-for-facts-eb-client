import type { MapSupportedSeries } from '@/schemas/advanced-map-analytics'
import type { Operand } from '@/schemas/charts'
import type { MapSeriesWarning } from './interfaces'

/**
 * The API's warning for a series whose saved INS selection it does not accept: the map's other series have their values,
 * this one has none until its author chooses again. Its values are not given, which is not the same as no data.
 */
export const REFUSED_SERIES_WARNING = 'INS_MAP_SELECTION_REFUSED'

const NONE: ReadonlySet<string> = new Set()

/** The refused series and every series made from one: all without a value. */
export function refusedSeriesIds(allSeries: readonly MapSupportedSeries[], warnings: readonly MapSeriesWarning[] = []): ReadonlySet<string> {
  const refused = new Set(warnings.filter((warning) => warning.type === REFUSED_SERIES_WARNING).map((warning) => warning.seriesId))
  if (refused.size === 0) return NONE
  return new Set(allSeries.map(({ id }) => id).filter((id) => seriesLineage(id, allSeries).some((part) => refused.has(part.id))))
}

/**
 * The active series and every series it is made from, through grouped sources and calculation operands, each once
 * (the active one first): whose sources the source line names and whose warnings concern the map.
 */
export function seriesLineage(activeSeriesId: string | undefined, allSeries: readonly MapSupportedSeries[]): MapSupportedSeries[] {
  const byId = new Map(allSeries.map((series) => [series.id, series]))
  const lineage: MapSupportedSeries[] = []
  const seen = new Set<string>()
  const visit = (id: string) => {
    const series = byId.get(id)
    if (!series || seen.has(id)) return
    seen.add(id)
    lineage.push(series)
    if (series.type === 'map-grouped-value-series') visit(series.sourceSeriesId)
    if (series.type !== 'aggregated-series-calculation') return
    const operands = (operand: Operand) => {
      if (typeof operand === 'string') visit(operand)
      else if (typeof operand === 'object') operand.args.forEach(operands)
    }
    operands(series.calculation)
  }
  if (activeSeriesId !== undefined) visit(activeSeriesId)
  return lineage
}
