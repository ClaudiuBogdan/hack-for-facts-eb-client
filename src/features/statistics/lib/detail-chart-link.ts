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
import { parseWireDecimal } from './value-status'

export type DetailChartOptions = Parameters<typeof buildInsComparisonChartLink>[0]

/** The colour the page draws its own series in. */
const SERIES_COLOR = '#1d4ed8'

/**
 * The dataset page's series as a chart on the chart page: one INS series of the same cell (territory,
 * non-geographic members, unit, cadence) over the years on screen, every period with a value.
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
  /** The rows the page draws, oldest first. */
  readonly rows: readonly InsObservation[]
  /** The page draws its chart from these rows. */
  readonly drawn: boolean
}): DetailChartOptions | null {
  const { dataset, title, territoryLabel, unitWord, scope, sampleRow, periodicity, rows, drawn } = params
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

  // The periods with a value, asked for by name: the source may lack a period inside the window (IPC101A has no 2016),
  // and an interval over it empties the whole series on the chart page.
  const dates = rows.filter((row) => parseWireDecimal(row.value) !== null).map((row) => row.time_period.iso_period)
  const from = dates[0]
  const to = dates[dates.length - 1]
  if (!from || !to) return null

  return {
    datasetCode: dataset.code,
    title,
    cadence: periodicity,
    unitCode: scope.unitCode,
    unit: unitWord,
    classificationPins: [...scope.classifications]
      .filter(([typeCode]) => !geographyTypes.has(typeCode))
      .map(([typeCode, code]) => `${typeCode}:${code}`),
    series: [{ code: territory.code, level: territory.level, label: territoryLabel || title, color: SERIES_COLOR, from, to, dates }],
  }
}
