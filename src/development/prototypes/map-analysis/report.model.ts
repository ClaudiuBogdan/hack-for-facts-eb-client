import { buildLegendScale } from '@/features/map-viewer/map/map-viewer-layers'
import { modelColouringGroupWorkspace, type MapViewerGroupAggregate, type MapViewerModel, type MapViewerSeries } from '@/features/map-viewer/model/map-viewer-model'
import { mapDecimalToRenderNumber } from '@/lib/map-series/decimal'
import { isFinancialPerCapita } from '@/lib/map-series/financial-groups'
import type { ValueScale } from './report.stats'

/**
 * What the report reads from the viewer's model (`MapViewerModel`, the same public read and values the map and the
 * table show), turned into plain numbers once per series. Pure: no React, no texts.
 *
 * The values are those **before value filters** (`unfilteredValuesBySeriesId`): the report describes the whole
 * series, as the table does (audit 2.3).
 */

type RawVector = ReadonlyMap<string, string | number | undefined>

export type ReportDomain = 'uat' | 'group'

export interface ReportSeries {
  readonly id: string
  readonly label: string
  readonly unit: string | undefined
  /** Whether the series has a value per UAT (or county) or per group of the active set. */
  readonly domain: ReportDomain
  readonly definition: MapViewerSeries['definition']
}

/** The series a reader may choose, as the settings panel lists them, each with its unit and domain. */
export function reportSeriesOf(model: Pick<MapViewerModel, 'series' | 'tableData'>): ReportSeries[] {
  return model.series.map((entry) => ({
    id: entry.id,
    label: entry.label,
    unit: entry.unit?.trim() || undefined,
    domain: model.tableData.domainsBySeriesId.get(entry.id)?.type === 'group' ? 'group' : 'uat',
    definition: entry.definition,
  }))
}

/** A series' values as numbers, ascending, each with its key (a SIRUTA code or a group id). */
export interface ReportVector {
  readonly keys: readonly string[]
  readonly values: Float64Array
}

export const EMPTY_VECTOR: ReportVector = { keys: [], values: new Float64Array(0) }

/** Every key with a finite value, sorted by value (ties by key, so the order is the same on every render). */
export function buildReportVector(raw: RawVector | undefined): ReportVector {
  if (!raw) return EMPTY_VECTOR
  const entries: { key: string; value: number }[] = []
  for (const [key, text] of raw) {
    const value = mapDecimalToRenderNumber(text)
    if (value !== undefined) entries.push({ key, value })
  }
  entries.sort((a, b) => a.value - b.value || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))
  return { keys: entries.map((entry) => entry.key), values: Float64Array.from(entries, (entry) => entry.value) }
}

export function numbersByKey(vector: ReportVector): Map<string, number> {
  const byKey = new Map<string, number>()
  vector.keys.forEach((key, index) => byKey.set(key, vector.values[index]!))
  return byKey
}

/** The keys both series have a value for, with the two values: `x` the „față de” series, `y` the report's. */
export interface ReportPairs {
  readonly keys: readonly string[]
  readonly x: Float64Array
  readonly y: Float64Array
}

export function pairVectors(x: ReportVector, y: ReportVector): ReportPairs {
  const xByKey = numbersByKey(x)
  const keys: string[] = []
  const xs: number[] = []
  const ys: number[] = []
  y.keys.forEach((key, index) => {
    const other = xByKey.get(key)
    if (other === undefined) return
    keys.push(key)
    xs.push(other)
    ys.push(y.values[index]!)
  })
  return { keys, x: Float64Array.from(xs), y: Float64Array.from(ys) }
}

/** A population series: the natural „față de” for anything that grows with a place's size. */
export function isPopulationSeries(series: ReportSeries): boolean {
  return series.definition.type === 'geojson-dataset-series'
}

const CURRENCIES = new Set(['RON', 'EUR', 'USD'])

/** A money total (not per inhabitant, not a share): its large values mostly follow the place's size. */
export function isRawMoney(series: ReportSeries): boolean {
  return CURRENCIES.has(series.unit ?? '') && !isFinancialPerCapita(series.definition)
}

/** A per-inhabitant series of the same domain to point a reader of raw money at, when the map has one. */
export function perInhabitantSeriesOf(all: readonly ReportSeries[], active: ReportSeries): ReportSeries | undefined {
  return all.find((entry) => entry.id !== active.id && entry.domain === active.domain && isFinancialPerCapita(entry.definition))
}

/**
 * The series the report opens on „față de”: the one asked for when it can be chosen; else Population when it shares
 * the report series' domain; else the next series of that domain; else any other series (the section then says the two
 * cannot be compared).
 */
export function resolveVersusId(all: readonly ReportSeries[], activeId: string | undefined, requestedId?: string, authorDefaultId?: string): string | undefined {
  const active = all.find((entry) => entry.id === activeId)
  const others = all.filter((entry) => entry.id !== activeId)
  if (!active || others.length === 0) return undefined
  for (const wanted of [requestedId, authorDefaultId]) {
    if (wanted !== undefined && others.some((entry) => entry.id === wanted)) return wanted
  }
  const sameDomain = others.filter((entry) => entry.domain === active.domain)
  return (sameDomain.find(isPopulationSeries) ?? sameDomain[0] ?? others.find(isPopulationSeries) ?? others[0])?.id
}

// ---------------------------------------------------------------------------------------------------------------------
// The map's colour classes, for the band under the histogram
// ---------------------------------------------------------------------------------------------------------------------

export type ClassBand =
  /** Discrete classes with their bounds (`max` null: no upper bound). */
  | { readonly kind: 'classes'; readonly classes: readonly { readonly id: string; readonly min: number; readonly max: number | null; readonly color: string; readonly label: string }[] }
  /** A colour ramp, linear in the value between `min` and `max`, flat beyond them. */
  | { readonly kind: 'ramp'; readonly min: number; readonly max: number; readonly colors: readonly string[] }
  | { readonly kind: 'none' }

/** The colours the map gives the report's series, from the legend's own source (`buildLegendScale`, the bins preset). */
export function buildClassBand(model: MapViewerModel): ClassBand {
  if (model.status !== 'ready' || model.activeSeriesId === undefined) return { kind: 'none' }
  const { bins } = model
  if (bins.binsCanApply) {
    const classes = (bins.activeBinsPreset?.config.bins ?? [])
      .filter((bin) => !bin.disabled)
      .map((bin) => ({ id: bin.id, min: bin.min, max: bin.max, color: bin.color, label: bin.label }))
    return classes.length > 0 ? { kind: 'classes', classes } : { kind: 'none' }
  }
  const scale = buildLegendScale({
    valuesBySiruta: model.valuesBySiruta,
    groupAggregates: model.groupAggregates,
    activeGroupWorkspace: modelColouringGroupWorkspace(model),
    bins,
  })
  if (scale.kind !== 'gradient') return { kind: 'none' }
  const min = mapDecimalToRenderNumber(scale.min)
  const max = mapDecimalToRenderNumber(scale.max)
  if (min === undefined || max === undefined || !(max > min) || scale.colors.length < 2) return { kind: 'none' }
  return { kind: 'ramp', min, max, colors: scale.colors }
}

/** A ramp's stops as values: its colours sit at even steps of the value between `min` and `max`. */
export function rampStops(band: Extract<ClassBand, { kind: 'ramp' }>, steps = 10): { readonly value: number; readonly from: string; readonly to: string; readonly mix: number }[] {
  const segments = band.colors.length - 1
  return Array.from({ length: steps + 1 }, (_, index) => {
    const t = index / steps
    const at = Math.min(segments - 1e-9, t * segments)
    const segment = Math.floor(at)
    return { value: band.min + (band.max - band.min) * t, from: band.colors[segment]!, to: band.colors[segment + 1]!, mix: t >= 1 ? 1 : at - segment }
  })
}

// ---------------------------------------------------------------------------------------------------------------------
// Groups
// ---------------------------------------------------------------------------------------------------------------------

export interface ReportGroupMember {
  readonly key: string
  readonly value: number | undefined
}

export interface ReportGroupRow {
  readonly id: string
  readonly label: string
  /** The group's value as the map shows it: the members' sum, the server's per-inhabitant value, or none. */
  readonly value: number | undefined
  readonly status: MapViewerGroupAggregate['status']
  readonly membersWithValue: number | undefined
  readonly memberCount: number | undefined
  /** The members, with the value each has in the series the group is made from; the largest first, those without last. */
  readonly members: readonly ReportGroupMember[]
}

/** The id of the per-UAT series a group's members are read from: a grouped series' source, a UAT series itself. */
export function memberSeriesIdOf(series: ReportSeries): string | undefined {
  if (series.definition.type === 'map-grouped-value-series') return series.definition.sourceSeriesId
  return series.domain === 'uat' ? series.id : undefined
}

/**
 * One row per group of the map's active set, for the report's series: the value and the member counts are the model's
 * own (`groupAggregates`, built by `aggregateGroupMembers` and the server's group values), never recomputed here.
 */
export function buildGroupRows(model: Pick<MapViewerModel, 'activeGroupWorkspace' | 'groupAggregates'>, memberValues: ReadonlyMap<string, number> | undefined): ReportGroupRow[] {
  const groups = model.activeGroupWorkspace?.groups ?? []
  return groups.map((group) => {
    const aggregate = model.groupAggregates.get(group.id)
    const members = group.memberSirutaCodes
      .map((key) => ({ key, value: memberValues?.get(key) }))
      .sort((a, b) => (b.value ?? Number.NEGATIVE_INFINITY) - (a.value ?? Number.NEGATIVE_INFINITY) || (a.key < b.key ? -1 : 1))
    return {
      id: group.id,
      label: group.label?.trim() || group.id,
      value: mapDecimalToRenderNumber(aggregate?.value),
      status: aggregate?.status ?? 'empty',
      membersWithValue: aggregate?.membersWithValue,
      memberCount: aggregate?.memberCount,
      members,
    }
  })
}

export type GroupSortKey = 'label' | 'value' | 'members'

export interface GroupSort {
  readonly key: GroupSortKey
  readonly descending: boolean
}

/** Rows without a value go last, whatever the direction. */
export function sortGroupRows(rows: readonly ReportGroupRow[], sort: GroupSort): ReportGroupRow[] {
  const direction = sort.descending ? -1 : 1
  const read = (row: ReportGroupRow): number | undefined => (sort.key === 'value' ? row.value : sort.key === 'members' ? row.membersWithValue : undefined)
  return [...rows].sort((a, b) => {
    if (sort.key !== 'label') {
      const left = read(a)
      const right = read(b)
      if (left === undefined || right === undefined) {
        if (left !== right) return left === undefined ? 1 : -1
      } else if (left !== right) {
        return (left - right) * direction
      }
    }
    return a.label.localeCompare(b.label, 'ro') * (sort.key === 'label' ? direction : 1)
  })
}

// ---------------------------------------------------------------------------------------------------------------------
// The reader's choices, in the address
// ---------------------------------------------------------------------------------------------------------------------

export const SERIES_KEY = 'aSeries'
export const VERSUS_KEY = 'aVs'
export const SCALE_KEY = 'aScale'

export interface ReportSearch {
  /** The report's series; absent: the author's default, else the map's active series. */
  readonly seriesId?: string
  /** The „față de” series; absent: `resolveVersusId`. */
  readonly versusId?: string
  /** The scale the reader chose for the report's series; absent: the series' own (`autoScale`). */
  readonly scale?: ValueScale
}

type Search = Readonly<Record<string, unknown>>

/** An id from the address: the router reads `aSeries=2024` as a number. */
function readId(value: unknown): string | undefined {
  const text = typeof value === 'string' ? value.trim() : typeof value === 'number' && Number.isFinite(value) ? String(value) : ''
  return text.length > 0 ? text : undefined
}

/** Never throws: a missing or bad value is the default. */
export function parseReportSearch(search: Search): ReportSearch {
  const scale = search[SCALE_KEY]
  return {
    seriesId: readId(search[SERIES_KEY]),
    versusId: readId(search[VERSUS_KEY]),
    scale: scale === 'log' ? 'log' : scale === 'lin' ? 'linear' : undefined,
  }
}

/** The previous search with the report's keys set, every other key kept; a default removes its key. */
export function withReportSearch(previous: Search, next: ReportSearch): Record<string, unknown> {
  return {
    ...previous,
    [SERIES_KEY]: next.seriesId,
    [VERSUS_KEY]: next.versusId,
    [SCALE_KEY]: next.scale === undefined ? undefined : next.scale === 'log' ? 'log' : 'lin',
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// The author's settings (the editor's „Setări analiză”; in production a new `analysisReport` field of the map state)
// ---------------------------------------------------------------------------------------------------------------------

export const REPORT_SECTIONS = ['distribution', 'unusual', 'groups', 'relations'] as const
export type ReportSectionKey = (typeof REPORT_SECTIONS)[number]

export interface AnalysisReportSettings {
  /** Absent: the map's active series. */
  readonly defaultSeriesId?: string
  /** Absent: `resolveVersusId`'s own choice. */
  readonly defaultVersusId?: string
  readonly sections: Readonly<Record<ReportSectionKey, boolean>>
}

export const DEFAULT_REPORT_SETTINGS: AnalysisReportSettings = {
  sections: { distribution: true, unusual: true, groups: true, relations: true },
}
