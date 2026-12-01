import type { buildInsComparisonChartLink } from '@/lib/chart-links'
import { isInsChartPeriodicity } from '@/lib/ins/source-contract'
import type { InsDatasetDetails, InsObservation, InsPeriodicity } from '@/schemas/ins'
import {
  classificationTypeCode,
  dimensionsOfType,
  encodeTerritoryPin,
  parseComparisonToken,
  type EffectiveScope,
} from './dataset-selection'
import { rowTerritoryPin } from './detail-compare-link'
import type { TimeSeriesPoint } from './time-series'

export type DetailChartOptions = Parameters<typeof buildInsComparisonChartLink>[0]

/** The colour the page draws its own series in. */
const SERIES_COLOR = '#1d4ed8'

/**
 * The dataset page's series as a chart on the chart page: one INS series of the same cell (territory,
 * non-geographic members, unit, cadence), over the latest stretch of the page's chart without a gap.
 *
 * Only what the page itself draws, exactly: no link while the page draws no chart (`drawn`), the unit or the cadence
 * is unresolved, or the territory is one the chart page cannot ask for (a region). Never a fallback to the country,
 * which would chart other data under the same title. The territory is the one the scope names, or else the one the
 * rows resolved to (a geography pinned on its axis); a matrix with no geography axis is national.
 */
export function detailChartOptions(params: {
  readonly dataset: InsDatasetDetails
  readonly title: string
  readonly territoryLabel: string
  /** The unit word the page prints beside its figure; the chart's axis reads it. */
  readonly unitWord: string
  readonly scope: EffectiveScope
  readonly sampleRow: InsObservation | null
  readonly periodicity: InsPeriodicity
  /** The periods the page's chart draws, oldest first, a gap as `null` (already cut to its point cap). */
  readonly points: readonly TimeSeriesPoint[]
  /** The page draws its chart from a complete selection. */
  readonly drawn: boolean
}): DetailChartOptions | null {
  const { dataset, title, territoryLabel, unitWord, scope, sampleRow, periodicity, points, drawn } = params
  if (!drawn || scope.unitCode === null || !isInsChartPeriodicity(periodicity)) return null

  const geographyTypes = new Set(dimensionsOfType(dataset.dimensions, 'TERRITORIAL').map(classificationTypeCode))
  const pin =
    geographyTypes.size === 0
      ? 'cod:RO'
      : scope.territory
        ? encodeTerritoryPin(scope.territory)
        : rowTerritoryPin(sampleRow)
  const territory = pin === null ? null : parseComparisonToken(pin)
  if (territory === null) return null

  // The latest stretch without a gap: the chart page refuses an INS series with a period missing (IPC101A has no
  // 2016), and asked around the gap it would join the line where the page breaks it.
  let last = points.length - 1
  while (last >= 0 && points[last].value === null) last -= 1
  if (last < 0) return null
  let first = last
  while (first > 0 && points[first - 1].value !== null) first -= 1
  const from = points[first].period
  const to = points[last].period

  return {
    datasetCode: dataset.code,
    title,
    cadence: periodicity,
    unitCode: scope.unitCode,
    unit: unitWord,
    // Every pin the page filters its rows by (filterExactCell), the geography one included: two source members can
    // resolve to one county, and the place alone would read both.
    classificationPins: [...scope.classifications].map(([typeCode, code]) => `${typeCode}:${code}`),
    series: [{ code: territory.code, level: territory.level, label: territoryLabel || title, color: SERIES_COLOR, from, to }],
  }
}
