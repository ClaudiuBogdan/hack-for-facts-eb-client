import type { ExpressionSpecification, FilterSpecification, LayerSpecification, VectorSourceSpecification } from 'maplibre-gl'
import type { Feature, FeatureCollection, GeoJsonObject, Geometry, Point, Position } from 'geojson'
import { t } from '@lingui/core/macro'
import { formatAdvancedMapAnalyticsSeriesValue } from '@/components/maps/advanced-map-analytics/advanced-map-analytics-formatting'
import { DEFAULT_FEATURE_STYLE } from '@/components/maps/constants'
import { MAP_LABEL_FONTSTACK } from '@/components/maps/map-glyphs'
import { populationGridLayer, populationGridSource, roadsLayer, roadsSource } from '@/components/maps/map-overlay-layers'
import { getHeatmapColor } from '@/components/maps/utils'
import { ROMANIA_BOUNDS, SOURCE, UAT_LABEL_TEXT, uatLabelLayer, type MapTheme } from '@/features/landing/lib/budget-map-style'
import { createContinuousGradient } from '@/lib/map-bins/bins'
import { MapDecimal, getMapDecimalRanges, createMapDecimalNormalizer, readMapDecimal } from '@/lib/map-series/decimal'
import type { MapSeriesWarning } from '@/lib/map-series/interfaces'
import type { AdvancedMapAnalyticsMapLayers, MapGroupWorkspace, MapSupportedSeries } from '@/schemas/advanced-map-analytics'
import type { Operand } from '@/schemas/charts'
import type { MapViewerBins, MapViewerGroupAggregate, MapViewerModel } from '../model/map-viewer-model'

/**
 * The viewer map's MapLibre style, pure: sources, layers, the fill colour
 * expression built from the model, the group outline filter, label points,
 * the start camera and the hover content. `map-viewer-map.tsx` only applies
 * these.
 */

export const MAP_VIEWER_SOURCE = {
  units: 'units',
  counties: 'counties',
  countyLabels: 'county-labels',
  groups: 'group-outlines',
  groupLabels: 'group-labels',
  uatLabels: SOURCE.uatLabels,
  focusLabels: 'focus-labels',
} as const

export const MAP_VIEWER_LAYER = {
  fill: 'unit-fill',
  unitLine: 'unit-line',
  countyLine: 'county-line',
  groupHalo: 'group-halo',
  groupOutline: 'group-outline',
  groupFocus: 'group-focus',
  unitFocus: 'unit-focus',
  countyLabels: 'county-labels',
  groupLabels: 'group-labels',
  uatLabels: SOURCE.uatLabels,
  focusLabels: 'focus-labels',
} as const

/** What the reader shows or hides on the map (the settings panel's „Display"): the group outlines, and the labels. */
export interface MapViewerDisplay {
  readonly outlines: boolean
  readonly labels: boolean
}

export const DEFAULT_MAP_VIEWER_DISPLAY: MapViewerDisplay = { outlines: true, labels: true }

/**
 * Each switchable layer's visibility: the group outlines and their halo with `outlines`; the county and group names with
 * `labels`. The hovered or selected unit's outline and name stay: they answer the reader's own pointer.
 */
export function layerVisibility(display: MapViewerDisplay): ReadonlyArray<readonly [string, 'visible' | 'none']> {
  const shown = (on: boolean) => (on ? 'visible' : 'none')
  return [
    [MAP_VIEWER_LAYER.groupHalo, shown(display.outlines)],
    [MAP_VIEWER_LAYER.groupOutline, shown(display.outlines)],
    [MAP_VIEWER_LAYER.uatLabels, shown(display.labels)],
    [MAP_VIEWER_LAYER.countyLabels, shown(display.labels)],
    [MAP_VIEWER_LAYER.groupLabels, shown(display.labels)],
  ]
}

/** The no-data colour when the map has no bins preset, as the public view gives it. */
const FALLBACK_NO_DATA_COLOR = '#cccccc'
/** The public view's gradient when a preset has none. */
const FALLBACK_GRADIENT = { startColor: '#fff7bc', endColor: '#d7301f' }
/** The fill opacity the public view gives a coloured UAT; the no-data colour is drawn at the same. */
export const FILL_OPACITY = 0.7

const CODE: ExpressionSpecification = ['to-string', ['get', 'natcode']]

type MapValue = string | number | undefined

export function noDataColorOf(bins: MapViewerBins): string {
  return bins.activeNoDataConfig?.color ?? FALLBACK_NO_DATA_COLOR
}

export function noDataTextOf(bins: MapViewerBins): string {
  return bins.activeNoDataConfig?.label || t`No data`
}

/**
 * Each member's group in the active set, by SIRUTA; empty when the set has no groups (then UATs are what is
 * coloured, as in the editor). A SIRUTA listed in two groups belongs to the first.
 */
export function buildRenderKeys(workspace: MapGroupWorkspace | undefined): Map<string, string> {
  const keys = new Map<string, string>()
  for (const group of workspace?.groups ?? []) {
    for (const code of group.memberSirutaCodes) if (!keys.has(code)) keys.set(code, group.id)
  }
  return keys
}

export interface FillInputs {
  readonly valuesBySiruta: ReadonlyMap<string, MapValue>
  readonly groupAggregates: ReadonlyMap<string, MapViewerGroupAggregate>
  readonly activeGroupWorkspace: MapGroupWorkspace | undefined
  readonly bins: MapViewerBins
}

/** A group's value as anything that colours it reads it: a group the value filters remove has none. */
export function colourValueOfGroup(aggregate: MapViewerGroupAggregate | undefined): MapValue {
  return aggregate?.filtered ? undefined : aggregate?.value
}

/** The values the colours are made from, by group id when the active set has groups, by SIRUTA otherwise. */
function colourValues(inputs: FillInputs): ReadonlyMap<string, MapValue> {
  const groups = inputs.activeGroupWorkspace?.groups ?? []
  if (groups.length === 0) return inputs.valuesBySiruta
  return new Map(groups.map((group) => [group.id, colourValueOfGroup(inputs.groupAggregates.get(group.id))]))
}

/** The range the gradient and the heatmap scale stretch over: the preset's percentiles, else 5 to 95. */
function gradientRanges(bins: MapViewerBins, values: ReadonlyMap<string, MapValue>) {
  const config = bins.activeBinsPreset?.config
  const continuous = config?.intervalMode === 'continuous'
  return getMapDecimalRanges(values.values(), continuous ? (config?.continuousPercentiles?.min ?? 5) : 5, continuous ? (config?.continuousPercentiles?.max ?? 95) : 95)
}

function createHeatmapScale(range: { min: string; max: string }, noData: string) {
  const constant = new MapDecimal(range.min).eq(range.max)
  const normalize = createMapDecimalNormalizer(range.min, range.max)
  return (value: MapValue) => {
    const ratio = normalize(value)
    if (ratio === undefined) return undefined
    if (constant && ratio === 0) return DEFAULT_FEATURE_STYLE.fillColor ?? noData
    return getHeatmapColor(ratio)
  }
}

/**
 * A colour for each key with a value, on the public view's three paths: the discrete classes, the continuous
 * gradient, or the heatmap scale when there is no usable preset. A key without a value gets none (the no-data arm).
 */
export function colourByKey(inputs: FillInputs): Map<string, string> {
  const { bins } = inputs
  const values = colourValues(inputs)
  const colours = new Map<string, string>()
  const config = bins.activeBinsPreset?.config
  const continuous = config?.intervalMode === 'continuous'
  const noData = noDataColorOf(bins)
  if (bins.binsCanApply) {
    for (const [key, raw] of values) {
      const classified = bins.binsClassification.groupsBySiruta.get(key)
      if (classified && !classified.isNoData && readMapDecimal(raw) !== undefined) colours.set(key, classified.color)
    }
    return colours
  }

  const range = gradientRanges(bins, values)?.colourRange
  if (!range) return colours
  const colourOf = continuous
    ? createContinuousGradient(range, config.gradient ?? FALLBACK_GRADIENT, noData)
    : createHeatmapScale(range, noData)
  for (const [key, raw] of values) {
    const colour = colourOf(raw)
    if (colour !== undefined) colours.set(key, colour)
  }
  return colours
}

/**
 * `fill-color` as one `match` on the SIRUTA code, one arm per colour. A missing value, a filtered group, a UAT
 * outside the active set's groups and a code the model does not know all fall to the no-data colour, never to a class.
 */
export function buildFillColor(inputs: FillInputs): ExpressionSpecification | string {
  const noData = noDataColorOf(inputs.bins)
  const colours = colourByKey(inputs)
  const renderKeys = buildRenderKeys(inputs.activeGroupWorkspace)
  const codesByColour = new Map<string, string[]>()
  const add = (code: string, colour: string | undefined) => {
    if (!colour || code.length === 0) return
    const codes = codesByColour.get(colour)
    if (codes) codes.push(code)
    else codesByColour.set(colour, [code])
  }
  if ((inputs.activeGroupWorkspace?.groups.length ?? 0) > 0) {
    for (const [code, groupId] of renderKeys) add(code, colours.get(groupId))
  } else {
    for (const [code, colour] of colours) add(code, colour)
  }
  if (codesByColour.size === 0) return noData
  const arms = [...codesByColour.entries()].flatMap(([colour, codes]) => [codes, colour])
  return ['match', CODE, ...arms, noData] as unknown as ExpressionSpecification
}

/** The legend's scale, as the fill colours are made: the classes, or a gradient over the values' range. */
export type MapViewerLegendScale =
  | { readonly kind: 'classes'; readonly classes: readonly { readonly id: string; readonly label: string; readonly color: string }[] }
  | { readonly kind: 'gradient'; readonly min: string; readonly max: string; readonly dataRange: { readonly min: string; readonly max: string }; readonly colors: readonly string[] }
  | { readonly kind: 'none' }

const HEATMAP_STOPS = 11

/** The classes without the no-data entry (the legend shows that one itself), or the gradient the map colours along. */
export function buildLegendScale(inputs: FillInputs): MapViewerLegendScale {
  const { bins } = inputs
  if (bins.binsCanApply) {
    const classes = bins.binsClassification.palette.filter((entry) => !entry.isNoData).map((entry) => ({ id: entry.groupId, label: entry.label, color: entry.color }))
    return classes.length > 0 ? { kind: 'classes', classes } : { kind: 'none' }
  }
  const values = colourValues(inputs)
  const ranges = gradientRanges(bins, values)
  if (!ranges) return { kind: 'none' }
  const { colourRange: { min, max }, dataRange } = ranges
  const config = bins.activeBinsPreset?.config
  if (config?.intervalMode === 'continuous') {
    const gradient = config.gradient ?? FALLBACK_GRADIENT
    return { kind: 'gradient', min, max, dataRange, colors: [gradient.startColor, gradient.endColor] }
  }
  return { kind: 'gradient', min, max, dataRange, colors: Array.from({ length: HEATMAP_STOPS }, (_, index) => getHeatmapColor(index / (HEATMAP_STOPS - 1))) }
}

/** The loading wash: the theme's muted colour, faint enough never to read as the no-data colour or a class. */
export const LOADING_FILL_OPACITY = 0.15

type ModelStatus = MapViewerModel['status']

export interface FillPaint {
  readonly color: ExpressionSpecification | string
  readonly opacity: number
}

/**
 * The fill for the model's state. Unknown is not missing: while the values load, every unit gets the loading wash,
 * and when they cannot be had (unavailable, error) no fill at all; the no-data colour is only for a value the
 * loaded model lacks.
 */
export function buildFillPaint({ status, inputs, loadingColor }: { readonly status: ModelStatus; readonly inputs: FillInputs; readonly loadingColor: string }): FillPaint {
  if (status === 'ready') return { color: buildFillColor(inputs), opacity: FILL_OPACITY }
  return { color: loadingColor, opacity: status === 'loading' ? LOADING_FILL_OPACITY : 0 }
}

const groupIdIn = (ids: readonly string[]): FilterSpecification => ['in', ['get', 'groupId'], ['literal', [...ids]]] as FilterSpecification

/** Only the active set's outlines: the outline source may still hold another set's while it is rebuilt. */
export function buildGroupOutlineFilter(workspace: MapGroupWorkspace | undefined): FilterSpecification {
  return groupIdIn((workspace?.groups ?? []).map((group) => group.id))
}

/** The hovered and the selected group's outlines, drawn heavier: the active set's only, as the outlines. */
export function buildGroupFocusFilter(groupIds: readonly string[], workspace: MapGroupWorkspace | undefined): FilterSpecification {
  const active = new Set((workspace?.groups ?? []).map((group) => group.id))
  return groupIdIn(groupIds.filter((id) => active.has(id)))
}

// ── selection ───────────────────────────────────────────────────────────

export type MapViewerTarget = { readonly kind: 'uat'; readonly siruta: string } | { readonly kind: 'group'; readonly groupId: string }

/** A group's name wherever it is shown: its label, else its id. */
export function groupLabelOf(group: { readonly id: string; readonly label?: string }): string {
  return group.label?.trim() || group.id
}

/**
 * Whether a click also shows the tooltip. A mouse has shown it already on hover; a tap shows it only where no details
 * open for the tap (the embed): on a page the sheet shows the same, and both at once cover the map.
 */
export function showsTooltipOnClick({ pointerType, tapTooltip }: { readonly pointerType: string; readonly tapTooltip: boolean }): boolean {
  return pointerType !== 'mouse' && tapTooltip
}

/**
 * What a click on a UAT selects. A UAT series selects the UAT, even inside a group (its details then show the group);
 * a group series, or one whose domain is unknown, selects the UAT's group. A UAT outside the groups is itself.
 */
export function resolveClickTarget({
  siruta,
  renderKeys,
  activeSeriesDomain,
}: {
  readonly siruta: string
  readonly renderKeys: ReadonlyMap<string, string>
  readonly activeSeriesDomain: 'uat' | 'group' | undefined
}): MapViewerTarget {
  const groupId = renderKeys.get(siruta)
  return groupId && activeSeriesDomain !== 'uat' ? { kind: 'group', groupId } : { kind: 'uat', siruta }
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

/**
 * The map frame's size. Fixed at `height` (the embed); or, with `fitWidth` (the page), three quarters of the frame's
 * width, at least 280 px and at most `height`: Romania fitted to a phone's width fills the frame without empty bands.
 * Or, with `fill`, its parent's height (a full-bleed page whose box is sized by the viewport). Plain CSS, so the server
 * and the browser render the same frame and nothing moves on hydration.
 */
export function mapFrameSize({ height, fitWidth = false, fill = false }: { readonly height: number; readonly fitWidth?: boolean; readonly fill?: boolean }): {
  readonly className: string
  readonly style: { readonly height?: number; readonly maxHeight?: number }
} {
  if (fill) return { className: 'h-full', style: {} }
  return fitWidth ? { className: 'aspect-4/3 min-h-70', style: { maxHeight: height } } : { className: '', style: { height } }
}

/** What a selection and a hover belong to: the group set, the view type and the series. */
export function selectionScopeKey(model: Pick<MapViewerModel, 'activeGroupWorkspace' | 'mapViewType' | 'activeSeriesId'>): string {
  return JSON.stringify([model.activeGroupWorkspace?.id ?? null, model.mapViewType, model.activeSeriesId ?? null])
}

export interface SelectionScope {
  readonly key: string
  readonly ready: boolean
}

/**
 * Whether a selection (and the hover) is dropped: when its scope changes, or when a ready model goes back to loading.
 * Never when the values first arrive: a selection from the page address waits for them.
 */
export function shouldDropSelection({ previous, next }: { readonly previous: SelectionScope; readonly next: SelectionScope }): boolean {
  return previous.key !== next.key || (previous.ready && !next.ready)
}

/** A UAT's value before value filters, as the group counts read it, and whether the filters remove it from the map. */
export function readUatValue({
  siruta,
  valuesBySiruta,
  unfilteredValuesBySiruta,
}: {
  readonly siruta: string
  readonly valuesBySiruta: ReadonlyMap<string, MapValue>
  readonly unfilteredValuesBySiruta: ReadonlyMap<string, MapValue>
}): { readonly value: MapValue; readonly excluded: boolean } {
  const value = unfilteredValuesBySiruta.get(siruta)
  return { value, excluded: readMapDecimal(value) !== undefined && readMapDecimal(valuesBySiruta.get(siruta)) === undefined }
}

// ── hover content ───────────────────────────────────────────────────────

export interface MapViewerHover {
  readonly title: string
  /** The formatted value with its unit, or the text that stands for it (never a 0 for a missing value). */
  readonly value: string
  readonly missing: boolean
  readonly notes: readonly string[]
}

export function buildUatHover({
  name,
  value,
  unit,
  noDataText,
  excluded = false,
}: {
  readonly name: string
  readonly value: MapValue
  readonly unit: string | undefined
  readonly noDataText: string
  /** The map's value filters remove it: the value is shown, with the excluded text. */
  readonly excluded?: boolean
}): MapViewerHover {
  const missing = readMapDecimal(value) === undefined
  return { title: name, value: missing ? noDataText : formatAdvancedMapAnalyticsSeriesValue(value, unit), missing, notes: excluded ? [excludedByFiltersText()] : [] }
}

function unavailableText(reason: NonNullable<MapViewerGroupAggregate['unavailableReason']>): string {
  switch (reason) {
    case 'source_filtered_member':
    case 'source_unavailable_member':
      return t`no data for some members`
    case 'normalization_unavailable':
      return t`cannot be calculated per inhabitant`
    case 'invalid_group_request':
      return t`the group could not be calculated`
  }
}

/** A value the map's saved value filters remove: shown, never coloured. */
export function excludedByFiltersText(): string {
  return t`excluded by the map's filters`
}

/**
 * A warning in the site's words, by its code. A code without such words (a newer server code, or one whose meaning
 * is not settled here) keeps the message it came with; what only the editor needs is dropped (null).
 */
export function warningText(warning: Pick<MapSeriesWarning, 'type' | 'message'>): string | null {
  switch (warning.type) {
    case 'url_budget':
    case 'bins_auto_regenerated':
    case 'bins_large_count':
      return null
    case 'missing_dependency':
    case 'missing_grouping':
    case 'invalid_grouped_series':
    case 'domain_mismatch':
      return t`Part of this series could not be calculated.`
    case 'undefined_merge_result':
      return t`Some values could not be calculated.`
    case 'divide_by_zero':
      return t`Some values divide by zero and are left out.`
    case 'mixed_unit':
    case 'ins_mixed_units':
      return t`This series mixes different units.`
    case 'sparse_coverage':
      return t`Few UATs have a value for this series.`
    case 'missing_population':
      return t`Population is missing for some UATs.`
    case 'missing_dataset_code':
    case 'ins_dataset_missing':
      return t`The INS dataset could not be found.`
    case 'ins_no_observations':
    case 'ins_no_siruta_values':
      return t`INS has no values for this selection.`
    case 'invalid_row':
      return t`Some rows of the uploaded data were skipped.`
    case 'duplicate_row':
      return t`The uploaded data has duplicate rows.`
    case 'value_filter_no_matches':
      return t`The map's filters leave out every UAT.`
    case 'value_filter_invalid_rule':
    case 'value_filter_missing_series':
    case 'value_filter_missing_active_series':
    case 'value_filter_stats_invalid_parameters':
    case 'value_filter_stats_insufficient_sample':
    case 'value_filter_stats_zero_variance':
    case 'value_filter_stats_no_defined_values':
      return t`A filter of this map could not be applied.`
    case 'bins_invalid_config':
    case 'bins_no_active_series':
    case 'bins_active_preset_missing':
    case 'bins_empty_defined_values':
      return t`The map's colour classes could not be applied.`
    default:
      return warning.message
  }
}

export function buildGroupHover({
  name,
  aggregate,
  unit,
  noDataText,
}: {
  readonly name: string
  readonly aggregate: MapViewerGroupAggregate | undefined
  readonly unit: string | undefined
  readonly noDataText: string
}): MapViewerHover {
  const missing = readMapDecimal(aggregate?.value) === undefined
  let value = noDataText
  if (!missing) value = formatAdvancedMapAnalyticsSeriesValue(aggregate?.value, unit)
  else if (aggregate?.status === 'not_additive') value = t`cannot be added up`

  const notes: string[] = []
  const membersWithValue = aggregate?.membersWithValue
  const memberCount = aggregate?.memberCount
  if (membersWithValue !== undefined && memberCount !== undefined) notes.push(t`${membersWithValue} of ${memberCount} members have data`)
  if (aggregate?.unavailableReason) notes.push(unavailableText(aggregate.unavailableReason))
  if (aggregate?.filtered) notes.push(excludedByFiltersText())
  return { title: name, value, missing, notes }
}

export interface MapViewerHoverContent {
  readonly main: MapViewerHover
  /** A UAT series in a group set: the hovered UAT's group, shown after the UAT's own value. */
  readonly group?: MapViewerHover
  /** A group series: the hovered member, named only; the group's value is never shown as its own. */
  readonly member?: string
}

/**
 * What hovering (or tapping) a UAT shows. Outside a group set, or outside its groups, the UAT's own value. Inside a
 * group, a UAT series shows the UAT's own value and then its group's; a group series (whose value is copied onto
 * members) shows the group, naming the UAT. Without a known domain the group is shown, never a copied value.
 * Nothing until the model is ready: an unloaded value is not a missing one. A UAT the value filters remove shows its
 * value with the excluded text (the map leaves it uncoloured), never "no data".
 */
export function buildMapHover({
  status,
  siruta,
  unitName,
  valuesBySiruta,
  unfilteredValuesBySiruta,
  groupAggregates,
  activeGroupWorkspace,
  activeSeriesDomain,
  unit,
  noDataText,
  hasActiveSeries,
}: {
  readonly status: ModelStatus
  readonly siruta: string
  readonly unitName: string
  readonly valuesBySiruta: ReadonlyMap<string, MapValue>
  readonly unfilteredValuesBySiruta: ReadonlyMap<string, MapValue>
  readonly groupAggregates: ReadonlyMap<string, MapViewerGroupAggregate>
  readonly activeGroupWorkspace: MapGroupWorkspace | undefined
  readonly activeSeriesDomain: 'uat' | 'group' | undefined
  readonly unit: string | undefined
  readonly noDataText: string
  /** Without an active series there is no value to show (not a missing one): the unit is named only. */
  readonly hasActiveSeries: boolean
}): MapViewerHoverContent | null {
  if (status !== 'ready') return null
  if (!hasActiveSeries) return { main: { title: unitName, value: '', missing: false, notes: [] } }
  const uat = () => buildUatHover({ name: unitName, unit, noDataText, ...readUatValue({ siruta, valuesBySiruta, unfilteredValuesBySiruta }) })
  const group = activeGroupWorkspace?.groups.find((entry) => entry.memberSirutaCodes.includes(siruta))
  if (!group) return { main: uat() }
  const groupHover = buildGroupHover({ name: groupLabelOf(group), aggregate: groupAggregates.get(group.id), unit, noDataText })
  return activeSeriesDomain === 'uat' ? { main: uat(), group: groupHover } : { main: groupHover, member: unitName }
}

// ── geometry: label points, bounds, the start camera ─────────────────────

function ringArea(ring: readonly Position[]): number {
  let area = 0
  for (let i = 0; i < ring.length; i += 1) {
    const [x0 = 0, y0 = 0] = ring[i] ?? []
    const [x1 = 0, y1 = 0] = ring[(i + 1) % ring.length] ?? []
    area += x0 * y1 - x1 * y0
  }
  return area / 2
}

function ringCentroid(ring: readonly Position[]): [number, number] | null {
  if (ring.length === 0) return null
  const area = ringArea(ring)
  if (area === 0) {
    const sum = ring.reduce<[number, number]>((acc, [x = 0, y = 0]) => [acc[0] + x, acc[1] + y], [0, 0])
    return [sum[0] / ring.length, sum[1] / ring.length]
  }
  let cx = 0
  let cy = 0
  for (let i = 0; i < ring.length; i += 1) {
    const [x0 = 0, y0 = 0] = ring[i] ?? []
    const [x1 = 0, y1 = 0] = ring[(i + 1) % ring.length] ?? []
    const cross = x0 * y1 - x1 * y0
    cx += (x0 + x1) * cross
    cy += (y0 + y1) * cross
  }
  return [cx / (6 * area), cy / (6 * area)]
}

/** Where a shape's name goes: the centre of its largest polygon's outer ring. */
export function labelPointOf(geometry: Geometry | null | undefined): [number, number] | null {
  if (!geometry) return null
  const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.type === 'MultiPolygon' ? geometry.coordinates : []
  let largest: Position[] | undefined
  let largestArea = -1
  for (const polygon of polygons) {
    const outer = polygon[0]
    if (!outer) continue
    const area = Math.abs(ringArea(outer))
    if (area > largestArea) {
      largest = outer
      largestArea = area
    }
  }
  return largest ? ringCentroid(largest) : null
}

export type LabelPointCollection = FeatureCollection<Point, { readonly name: string; readonly code: string }>

/** A point per county: its name in capitals and its code, which the map shows where the name does not fit. */
export function countyLabelPoints(counties: GeoJsonObject | null | undefined): LabelPointCollection {
  const features = counties?.type === 'FeatureCollection' ? (counties as FeatureCollection).features : []
  const points: LabelPointCollection['features'] = []
  for (const feature of features) {
    const point = labelPointOf(feature.geometry)
    const name = String(feature.properties?.name ?? '').trim()
    if (!point || name.length === 0) continue
    points.push({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: point },
      properties: { name: name.toLocaleUpperCase('ro-RO'), code: String(feature.properties?.mnemonic ?? name) },
    })
  }
  return { type: 'FeatureCollection', features: points }
}

export type LngLatBox = [[number, number], [number, number]]

/**
 * A name for each group of the active set, at the top centre of its members' box: the label sits above the outline
 * (`text-anchor: bottom`), so it names a small group at the country's zoom without covering it, and never sits where the
 * hovered group's own name goes (its centre). A group with no known shape gets none.
 */
export function groupLabelPoints({
  workspace,
  features,
}: {
  readonly workspace: MapGroupWorkspace | undefined
  readonly features: readonly Feature<Geometry | null, Record<string, unknown> | null>[]
}): LabelPointCollection {
  const points: LabelPointCollection['features'] = []
  for (const group of workspace?.groups ?? []) {
    const box = boundsOfCodes(features, group.memberSirutaCodes)
    if (!box) continue
    points.push({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [(box[0][0] + box[1][0]) / 2, box[1][1]] },
      properties: { name: groupLabelOf(group), code: group.id },
    })
  }
  return { type: 'FeatureCollection', features: points }
}

function eachPosition(geometry: Geometry | null | undefined, visit: (position: Position) => void): void {
  if (!geometry) return
  switch (geometry.type) {
    case 'Point':
      visit(geometry.coordinates)
      return
    case 'MultiPoint':
    case 'LineString':
      geometry.coordinates.forEach(visit)
      return
    case 'MultiLineString':
    case 'Polygon':
      for (const line of geometry.coordinates) line.forEach(visit)
      return
    case 'MultiPolygon':
      for (const polygon of geometry.coordinates) for (const ring of polygon) ring.forEach(visit)
      return
    case 'GeometryCollection':
      for (const part of geometry.geometries) eachPosition(part, visit)
  }
}

/** The box holding the shapes with these SIRUTA codes; null when none is known. */
export function boundsOfCodes(features: readonly Feature<Geometry | null, Record<string, unknown> | null>[], codes: readonly string[]): LngLatBox | null {
  const wanted = new Set(codes)
  let west = Infinity
  let south = Infinity
  let east = -Infinity
  let north = -Infinity
  for (const feature of features) {
    if (!wanted.has(String(feature.properties?.natcode ?? ''))) continue
    eachPosition(feature.geometry, ([lng = NaN, lat = NaN]) => {
      if (!Number.isFinite(lng) || !Number.isFinite(lat)) return
      west = Math.min(west, lng)
      south = Math.min(south, lat)
      east = Math.max(east, lng)
      north = Math.max(north, lat)
    })
  }
  return Number.isFinite(west)
    ? [
        [west, south],
        [east, north],
      ]
    : null
}

/**
 * Where the map opens: a centre and zoom (the centre `[lat, lng]`, as the map state saves it) or fitted to some
 * UATs (or groups' members); Romania when unset or when none of the codes is known.
 */
export type MapViewerStartView = { readonly center: [number, number]; readonly zoom: number } | { readonly fitSiruta: readonly string[] }

export type StartCamera = { readonly kind: 'camera'; readonly center: [number, number]; readonly zoom: number } | { readonly kind: 'bounds'; readonly bounds: LngLatBox }

export function resolveStartCamera(
  startView: MapViewerStartView | undefined,
  features: readonly Feature<Geometry | null, Record<string, unknown> | null>[],
): StartCamera {
  if (startView && 'center' in startView) {
    const [lat, lng] = startView.center
    if (Number.isFinite(lat) && Number.isFinite(lng) && Number.isFinite(startView.zoom)) return { kind: 'camera', center: [lng, lat], zoom: startView.zoom }
  }
  const fitted = startView && 'fitSiruta' in startView ? boundsOfCodes(features, startView.fitSiruta) : null
  return { kind: 'bounds', bounds: fitted ?? ROMANIA_BOUNDS }
}

/** A start view's identity: the same view from a new object is the same key. */
export function startViewKey(startView: MapViewerStartView | undefined): string {
  return JSON.stringify(startView ?? null)
}

/**
 * Whether to move the map to the start view: once the model is ready, for a view not applied yet, and never once the
 * reader has moved the map themselves.
 */
export function shouldApplyStartView({
  ready,
  userMoved,
  appliedKey,
  nextKey,
}: {
  readonly ready: boolean
  readonly userMoved: boolean
  readonly appliedKey: string | null
  readonly nextKey: string
}): boolean {
  return ready && !userMoved && appliedKey !== nextKey
}

/** The landing's padded Romania box: the map cannot be panned past it (it grows to hold a start view outside it). */
export const PADDED_ROMANIA_BOUNDS: LngLatBox = [
  [ROMANIA_BOUNDS[0][0] - 2, ROMANIA_BOUNDS[0][1] - 1.5],
  [ROMANIA_BOUNDS[1][0] + 2, ROMANIA_BOUNDS[1][1] + 1.5],
]

// ── layers ──────────────────────────────────────────────────────────────

/** `InteractiveMap`'s group outline: width and opacity; the colour follows the theme. */
const GROUP_LINE_WIDTH = 2.5
const GROUP_LINE_OPACITY = 0.9
/**
 * Thinner at the country's zoom, where a 2.5 px line over a small group reads as a dark blot; a background-coloured
 * halo under it parts it from the fills.
 */
const groupLineWidth = (extra: number): ExpressionSpecification => ['interpolate', ['linear'], ['zoom'], 5, 1.25 + extra, 8, GROUP_LINE_WIDTH + extra]
const HALO = 1.5
/** County names: the code below this zoom, where the names do not fit (the landing's `COUNTY_NAME_ZOOM`, 700 px). */
const COUNTY_NAME_ZOOM = Math.log2((700 * 360) / (512 * 9.45))

const focused: ExpressionSpecification = ['any', ['boolean', ['feature-state', 'hover'], false], ['boolean', ['feature-state', 'selected'], false]]

/** Every layer, in drawing order. The fill colour and the two filters are set from the model afterwards. */
export function mapViewerLayers(theme: MapTheme, noDataColor: string): LayerSpecification[] {
  return [
    { id: MAP_VIEWER_LAYER.fill, type: 'fill', source: MAP_VIEWER_SOURCE.units, paint: { 'fill-color': noDataColor, 'fill-opacity': FILL_OPACITY } },
    {
      // The borders between UATs appear as the reader comes closer, in the background colour.
      id: MAP_VIEWER_LAYER.unitLine,
      type: 'line',
      source: MAP_VIEWER_SOURCE.units,
      paint: { 'line-color': theme.background, 'line-width': ['interpolate', ['linear'], ['zoom'], 5.5, 0, 7, 0.5, 10, 1] },
    },
    {
      id: MAP_VIEWER_LAYER.countyLine,
      type: 'line',
      source: MAP_VIEWER_SOURCE.counties,
      paint: { 'line-color': theme.foreground, 'line-opacity': 0.5, 'line-width': ['interpolate', ['linear'], ['zoom'], 5, 0.5, 10, 1.25] },
    },
    {
      id: MAP_VIEWER_LAYER.groupHalo,
      type: 'line',
      source: MAP_VIEWER_SOURCE.groups,
      filter: buildGroupOutlineFilter(undefined),
      layout: { 'line-join': 'round', 'line-cap': 'round' },
      paint: { 'line-color': theme.background, 'line-width': groupLineWidth(2), 'line-opacity': 0.85 },
    },
    {
      id: MAP_VIEWER_LAYER.groupOutline,
      type: 'line',
      source: MAP_VIEWER_SOURCE.groups,
      filter: buildGroupOutlineFilter(undefined),
      layout: { 'line-join': 'round', 'line-cap': 'round' },
      paint: { 'line-color': theme.foreground, 'line-width': groupLineWidth(0), 'line-opacity': GROUP_LINE_OPACITY },
    },
    {
      id: MAP_VIEWER_LAYER.groupFocus,
      type: 'line',
      source: MAP_VIEWER_SOURCE.groups,
      filter: buildGroupFocusFilter([], undefined),
      layout: { 'line-join': 'round', 'line-cap': 'round' },
      paint: { 'line-color': theme.foreground, 'line-width': groupLineWidth(1.5) },
    },
    {
      id: MAP_VIEWER_LAYER.unitFocus,
      type: 'line',
      source: MAP_VIEWER_SOURCE.units,
      paint: { 'line-color': theme.foreground, 'line-width': ['case', focused, 2, 0] },
    },
    uatLabelLayer(theme),
    {
      id: MAP_VIEWER_LAYER.countyLabels,
      type: 'symbol',
      source: MAP_VIEWER_SOURCE.countyLabels,
      layout: {
        'text-field': ['step', ['zoom'], ['get', 'code'], COUNTY_NAME_ZOOM, ['get', 'name']],
        'text-font': [MAP_LABEL_FONTSTACK],
        'text-size': 10,
        'text-letter-spacing': 0.08,
        'text-padding': 2,
      },
      paint: { 'text-color': theme.muted, 'text-halo-color': theme.background, 'text-halo-width': HALO },
    },
    {
      // Above the county names, so a group's name wins a collision with a county's.
      id: MAP_VIEWER_LAYER.groupLabels,
      type: 'symbol',
      source: MAP_VIEWER_SOURCE.groupLabels,
      layout: {
        'text-field': ['get', 'name'],
        'text-font': [MAP_LABEL_FONTSTACK],
        'text-size': 11,
        'text-anchor': 'bottom',
        'text-offset': [0, -0.25],
        'text-max-width': 10,
        'text-padding': 2,
      },
      paint: { 'text-color': theme.foreground, 'text-halo-color': theme.background, 'text-halo-width': HALO },
    },
    {
      id: MAP_VIEWER_LAYER.focusLabels,
      type: 'symbol',
      source: MAP_VIEWER_SOURCE.focusLabels,
      layout: {
        'text-field': UAT_LABEL_TEXT,
        'text-font': [MAP_LABEL_FONTSTACK],
        'text-size': 12,
        'text-max-width': 12,
        'text-allow-overlap': true,
        'text-ignore-placement': false,
      },
      paint: { 'text-color': theme.foreground, 'text-halo-color': theme.background, 'text-halo-width': HALO },
    },
  ]
}

/** What a switch of theme re-paints. */
export function themePaint(theme: MapTheme): ReadonlyArray<readonly [string, 'line-color' | 'text-color' | 'text-halo-color', string]> {
  return [
    [MAP_VIEWER_LAYER.unitLine, 'line-color', theme.background],
    [MAP_VIEWER_LAYER.countyLine, 'line-color', theme.foreground],
    [MAP_VIEWER_LAYER.groupHalo, 'line-color', theme.background],
    [MAP_VIEWER_LAYER.groupOutline, 'line-color', theme.foreground],
    [MAP_VIEWER_LAYER.groupFocus, 'line-color', theme.foreground],
    [MAP_VIEWER_LAYER.unitFocus, 'line-color', theme.foreground],
    [MAP_VIEWER_LAYER.countyLabels, 'text-color', theme.muted],
    [MAP_VIEWER_LAYER.countyLabels, 'text-halo-color', theme.background],
    [MAP_VIEWER_LAYER.groupLabels, 'text-color', theme.foreground],
    [MAP_VIEWER_LAYER.groupLabels, 'text-halo-color', theme.background],
    [MAP_VIEWER_LAYER.uatLabels, 'text-color', theme.foreground],
    [MAP_VIEWER_LAYER.uatLabels, 'text-halo-color', theme.background],
    [MAP_VIEWER_LAYER.focusLabels, 'text-color', theme.foreground],
    [MAP_VIEWER_LAYER.focusLabels, 'text-halo-color', theme.background],
  ]
}

/**
 * Each group's label point, the centre of its members' bounds, worked out once per group for the shapes and the set
 * given: the pointer crossing a group's members asks for it on every move.
 */
export function createGroupCentres(
  features: readonly Feature<Geometry | null, Record<string, unknown> | null>[],
  workspace: MapGroupWorkspace | undefined,
): (groupId: string) => [number, number] | null {
  const centres = new Map<string, [number, number] | null>()
  return (groupId) => {
    const known = centres.get(groupId)
    if (known !== undefined) return known
    const group = workspace?.groups.find((entry) => entry.id === groupId)
    const box = group ? boundsOfCodes(features, group.memberSirutaCodes) : null
    const centre: [number, number] | null = box ? [(box[0][0] + box[1][0]) / 2, (box[0][1] + box[1][1]) / 2] : null
    centres.set(groupId, centre)
    return centre
  }
}

/**
 * Writes the hover and selection labels only when what they name changes (`key`), or what they are built from
 * (`inputs`, by identity: new shapes, a new set): moving between two members of one group writes nothing.
 */
export function createLabelWriter<T>(write: (data: T) => void): (key: string, build: () => T, inputs?: readonly unknown[]) => void {
  let last: { readonly key: string; readonly inputs: readonly unknown[] } | undefined
  return (key, build, inputs = []) => {
    if (last && last.key === key && last.inputs.length === inputs.length && last.inputs.every((input, index) => input === inputs[index])) return
    last = { key, inputs }
    write(build())
  }
}

/** The map's view as the address keeps it: MapLibre's centre is `lng, lat`, the address's `[lat, lng]`. */
export function viewportOfCamera(center: { readonly lng: number; readonly lat: number }, zoom: number): { readonly center: [number, number]; readonly zoom: number } {
  return { center: [center.lat, center.lng], zoom }
}

/** The saved map's overlays (`mapLayers`), as the viewer draws them. */
export const MAP_VIEWER_OVERLAY = {
  roadsSource: 'roads',
  roads: 'roads-line',
  populationGridSource: 'population-grid',
  populationGrid: 'population-grid-fill',
} as const

export interface MapViewerOverlay {
  readonly sourceId: string
  readonly source: VectorSourceSpecification
  readonly layer: LayerSpecification
  readonly beforeId: string
  readonly visibility: 'visible' | 'none'
}

/**
 * What the published map's layer settings show, as today's page showed them: the county boundaries (on unless saved
 * off), and the roads and the population grid (off unless saved on), from the editor's own files and styles, under the
 * units' outlines (the grid under the roads). An overlay saved off is listed only to be hidden if it was drawn.
 */
export function savedMapLayers(mapLayers: AdvancedMapAnalyticsMapLayers | undefined): {
  readonly countyLine: 'visible' | 'none'
  readonly overlays: readonly MapViewerOverlay[]
} {
  const shown = (on: boolean | undefined) => (on ? 'visible' : 'none')
  return {
    countyLine: shown(mapLayers?.countyBoundaries ?? true),
    overlays: [
      {
        sourceId: MAP_VIEWER_OVERLAY.populationGridSource,
        source: populationGridSource(),
        layer: populationGridLayer({ id: MAP_VIEWER_OVERLAY.populationGrid, source: MAP_VIEWER_OVERLAY.populationGridSource }),
        beforeId: MAP_VIEWER_LAYER.unitLine,
        visibility: shown(mapLayers?.populationGrid),
      },
      {
        sourceId: MAP_VIEWER_OVERLAY.roadsSource,
        source: roadsSource(),
        layer: roadsLayer({ id: MAP_VIEWER_OVERLAY.roads, source: MAP_VIEWER_OVERLAY.roadsSource }),
        beforeId: MAP_VIEWER_LAYER.unitLine,
        visibility: shown(mapLayers?.roads),
      },
    ],
  }
}

/**
 * Where an overlay goes in the map's layers: under the first overlay listed after it that the map already draws (the
 * grid under roads drawn earlier, Astra r2 6), else under its own `beforeId` when the map has it, else on top.
 */
export function overlayInsertBefore(overlays: readonly MapViewerOverlay[], index: number, hasLayer: (id: string) => boolean): string | undefined {
  const above = overlays.slice(index + 1).find((overlay) => hasLayer(overlay.layer.id))
  if (above) return above.layer.id
  const own = overlays[index]?.beforeId
  return own && hasLayer(own) ? own : undefined
}
