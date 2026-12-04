import { insSourceMemberCodeSchema, isInsChartPeriodicity } from '@/lib/ins/source-contract'
import {
  AdvancedMapAnalyticsUrlStateSchema,
  createAdvancedMapAnalyticsId,
  type AdvancedMapAnalyticsUrlState,
} from '@/schemas/advanced-map-analytics'
import type { InsDatasetDetails, InsDimension, InsPeriodicity } from '@/schemas/ins'
import { classificationTypeCode, dimensionsOfType, type EffectiveScope } from './dataset-selection'

export type DetailMapOptions = {
  readonly datasetCode: string
  readonly title: string
  readonly unit: string
  readonly unitCode: string
  readonly periodicity: 'ANNUAL' | 'QUARTERLY' | 'MONTHLY'
  readonly classificationSelections: Readonly<Record<string, readonly string[]>>
  readonly mapViewType: 'UAT' | 'County'
}

/** The map reads a source pin as `D<axis index>` → one source member code (the server refuses any other shape). */
const MAP_PIN_TYPE = /^D(?:0|[1-9]\d*)$/
/** The map API keeps a map's title to 200 characters; some INS names are longer. */
const MAP_TITLE_MAX = 200

/**
 * The dataset page's selection as a map in the map editor: the same cell (non-geographic pins, unit, cadence) for
 * every town, or every county when INS publishes the set by county only, at the latest period each place has.
 *
 * Only for a set INS publishes by town (with SIRUTA codes) or by county, once the page's selection is complete;
 * never the page's own place or its geography pin, which would leave one area on the map.
 * A pin the map cannot read gives no map, never a map of other data.
 */
export function detailMapOptions(params: {
  readonly dataset: InsDatasetDetails
  readonly title: string
  readonly unitWord: string
  readonly scope: EffectiveScope
  readonly periodicity: InsPeriodicity | null
  /** The axes the page could not resolve. A geography axis does not count: the map leaves the place out, so a place
   * with no rows (its geography unresolved) still has a map of every other place. */
  readonly unresolvedDimensions: readonly InsDimension[]
}): DetailMapOptions | null {
  const { dataset, title, unitWord, scope, periodicity, unresolvedDimensions } = params
  const complete = unresolvedDimensions.every((dimension) => dimension.type === 'TERRITORIAL')
  const geographyTypes = new Set(dimensionsOfType(dataset.dimensions, 'TERRITORIAL').map(classificationTypeCode))
  // The town map places rows by SIRUTA code (`has_siruta`: the set has town rows with one); the county map by county
  // code, which every county row has.
  const mapViewType = dataset.has_uat_data && dataset.has_siruta ? 'UAT' : dataset.has_county_data ? 'County' : null
  if (
    !complete ||
    geographyTypes.size === 0 ||
    mapViewType === null ||
    dataset.data_status === 'CATALOG_ONLY' ||
    scope.unitCode === null ||
    periodicity === null ||
    !isInsChartPeriodicity(periodicity)
  )
    return null

  const pins = [...scope.classifications].filter(([typeCode]) => !geographyTypes.has(typeCode))
  if (pins.some(([typeCode, code]) => !MAP_PIN_TYPE.test(typeCode) || !insSourceMemberCodeSchema.safeParse(code).success)) return null

  return {
    datasetCode: dataset.code,
    title,
    unit: unitWord,
    unitCode: scope.unitCode,
    periodicity,
    classificationSelections: Object.fromEntries(pins.map(([typeCode, code]) => [typeCode, [code]])),
    mapViewType,
  }
}

/** A fresh map for the editor (new ids and dates): call it when the reader asks for the map, not while rendering. */
export function buildDetailMapState(options: DetailMapOptions): AdvancedMapAnalyticsUrlState {
  const seriesId = createAdvancedMapAnalyticsId()
  const pinned = Object.keys(options.classificationSelections).length > 0
  return AdvancedMapAnalyticsUrlStateSchema.parse({
    // The series keeps the whole name; the map's title is cut to what the map API stores.
    mapName: options.title.length > MAP_TITLE_MAX ? `${options.title.slice(0, MAP_TITLE_MAX - 1).trimEnd()}…` : options.title,
    activeView: 'map',
    mapViewType: options.mapViewType,
    activeSeriesId: seriesId,
    series: [
      {
        id: seriesId,
        type: 'ins-series',
        label: options.title,
        unit: options.unit,
        datasetCode: options.datasetCode,
        unitCodes: [options.unitCode],
        periodicity: options.periodicity,
        ...(pinned ? { classificationSelections: options.classificationSelections } : {}),
        aggregation: 'sum',
        hasValue: true,
      },
    ],
  })
}
