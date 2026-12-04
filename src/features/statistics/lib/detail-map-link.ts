import { isInsChartPeriodicity } from '@/lib/ins/source-contract'
import {
  AdvancedMapAnalyticsUrlStateSchema,
  createAdvancedMapAnalyticsId,
  type AdvancedMapAnalyticsUrlState,
} from '@/schemas/advanced-map-analytics'
import type { InsDatasetDetails, InsPeriodicity } from '@/schemas/ins'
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

/** The map reads a source pin as `D<axis index>` → one member code (the server refuses any other shape). */
const MAP_PIN_TYPE = /^D(?:0|[1-9]\d*)$/
const MAP_PIN_MEMBER = /^(?:0|[1-9]\d*)$/

/**
 * The dataset page's selection as a map in the map editor: the same cell (non-geographic pins, unit, cadence) for
 * every town, or every county when INS publishes the set by county only, at the latest period each place has.
 *
 * Only for a set INS publishes by town (with SIRUTA codes) or by county, once the page's selection is complete; never the page's own place or its geography pin, which would leave one area on the map.
 * A pin the map cannot read gives no map, never a map of other data.
 */
export function detailMapOptions(params: {
  readonly dataset: InsDatasetDetails
  readonly title: string
  readonly unitWord: string
  readonly scope: EffectiveScope
  readonly periodicity: InsPeriodicity | null
  /** The page's selection names every axis, unit and cadence. */
  readonly complete: boolean
}): DetailMapOptions | null {
  const { dataset, title, unitWord, scope, periodicity, complete } = params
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
  if (pins.some(([typeCode, code]) => !MAP_PIN_TYPE.test(typeCode) || !MAP_PIN_MEMBER.test(code))) return null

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
    mapName: options.title,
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
