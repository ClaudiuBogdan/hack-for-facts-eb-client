import { mapDecimalToRenderNumber } from '@/lib/map-series/decimal'
import { isFinancialPerCapita } from '@/lib/map-series/financial-groups'
import { seriesGroupAggregation, type GroupAggregate } from '@/lib/map-series/group-aggregate'
import { getOrderedMemberCodes } from '@/lib/map-series/grouping'
import type { MapGroupWorkspace } from '@/schemas/advanced-map-analytics'
import type { ValueScale } from '../stats/stats'
import type { ClassBand, ReportGroupRow, ReportSeries, ReportVector } from './input'

/**
 * The report's pure helpers over `MapAnalysisInput`'s parts: values turned into numbers once per series, pairs of
 * series, the „față de” default, the colour band's stops, the group rows and the reader's choices in the address. No
 * React, no texts.
 */

type RawVector = ReadonlyMap<string, string | number | undefined>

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

/** The last filter of each vector, so a render with the same vector and places gets the same object back. */
const onMapCache = new WeakMap<ReportVector, { readonly places: ReadonlyMap<string, unknown>; readonly result: ReportVector }>()

/**
 * The vector's values for the map's places only: a code with no place on the map is out of the count and the
 * statistics. The same object when every key is a place, or when the places are not known yet (none).
 */
export function placesOnMap(vector: ReportVector, places: ReadonlyMap<string, unknown>): ReportVector {
  if (places.size === 0 || vector.keys.every((key) => places.has(key))) return vector
  const cached = onMapCache.get(vector)
  if (cached && cached.places === places) return cached.result
  const keys: string[] = []
  const values: number[] = []
  vector.keys.forEach((key, index) => {
    if (!places.has(key)) return
    keys.push(key)
    values.push(vector.values[index]!)
  })
  const result: ReportVector = { keys, values: Float64Array.from(values) }
  onMapCache.set(vector, { places, result })
  return result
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

/** Two series of the same places: both per UAT, or both per group of the same group set. */
export function isSameDomain(a: Pick<ReportSeries, 'domain' | 'groupWorkspaceId'>, b: Pick<ReportSeries, 'domain' | 'groupWorkspaceId'>): boolean {
  return a.domain === b.domain && (a.domain !== 'group' || a.groupWorkspaceId === b.groupWorkspaceId)
}

/**
 * The series the report opens on „față de”: the one asked for when it can be chosen; else Population when it shares
 * the report series' domain (`isSameDomain`); else the next series of that domain; else any other series (the section
 * then says the two cannot be compared).
 */
export function resolveVersusId(all: readonly ReportSeries[], activeId: string | undefined, requestedId?: string, authorDefaultId?: string): string | undefined {
  const active = all.find((entry) => entry.id === activeId)
  const others = all.filter((entry) => entry.id !== activeId)
  if (!active || others.length === 0) return undefined
  for (const wanted of [requestedId, authorDefaultId]) {
    if (wanted !== undefined && others.some((entry) => entry.id === wanted)) return wanted
  }
  const sameDomain = others.filter((entry) => isSameDomain(entry, active))
  return (sameDomain.find(isPopulationSeries) ?? sameDomain[0] ?? others.find(isPopulationSeries) ?? others[0])?.id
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

/** A group's value and member counts as the host computed them for the analysed series. */
export type ReportGroupAggregate = Pick<GroupAggregate, 'value' | 'status'> & {
  readonly membersWithValue?: number
  readonly memberCount?: number
}

export interface ReportGroupSource {
  readonly activeGroupWorkspace: Pick<MapGroupWorkspace, 'groups'> | undefined
  /** By group id. */
  readonly groupAggregates: ReadonlyMap<string, ReportGroupAggregate>
}

/** The id of the per-UAT series a group's members are read from: a grouped series' source, a UAT series itself. */
export function memberSeriesIdOf(series: ReportSeries): string | undefined {
  if (series.definition.type === 'map-grouped-value-series') return series.definition.sourceSeriesId
  return series.domain === 'uat' ? series.id : undefined
}

/**
 * What a group's value is, for its column head: the members' sum („Total”), the server's per-inhabitant value, the first
 * member's value (a grouped series made with `first`), or a value that is not a sum (a percentage, a rate, a calculation
 * over groups). `member` is the series the members are read from (`memberSeriesIdOf`).
 */
export type GroupValueKind = 'total' | 'per_inhabitant' | 'first' | 'value'

export function groupValueKind(series: ReportSeries, member: Pick<ReportSeries, 'unit' | 'definition'> | undefined): GroupValueKind {
  const definition = series.definition
  if (definition.type === 'map-grouped-value-series') {
    if (definition.aggregation === 'first') return 'first'
    if (!member) return 'value'
    const aggregation = seriesGroupAggregation(member.definition, member.unit)
    return aggregation === 'server' ? 'per_inhabitant' : aggregation === 'sum' ? 'total' : 'value'
  }
  if (series.domain === 'group') return 'value'
  const aggregation = seriesGroupAggregation(definition, series.unit)
  return aggregation === 'server' ? 'per_inhabitant' : aggregation === 'sum' ? 'total' : 'value'
}

/**
 * One row per group of the map's active set, for the analysed series: the value and the member counts are the host's
 * own (`aggregateGroupMembers` and the server's group values), never recomputed here.
 */
export function buildGroupRows(source: ReportGroupSource, memberValues: ReadonlyMap<string, number> | undefined): ReportGroupRow[] {
  const groups = source.activeGroupWorkspace?.groups ?? []
  return groups.map((group) => {
    const aggregate = source.groupAggregates.get(group.id)
    const members = group.memberSirutaCodes
      .map((key) => ({ key, value: memberValues?.get(key) }))
      .sort((a, b) => (b.value ?? Number.NEGATIVE_INFINITY) - (a.value ?? Number.NEGATIVE_INFINITY) || (a.key < b.key ? -1 : 1))
    const firstKey = group.primarySirutaCode ?? getOrderedMemberCodes(group.memberSirutaCodes, group.memberOrder)[0]
    return {
      id: group.id,
      label: group.label?.trim() || group.id,
      value: mapDecimalToRenderNumber(aggregate?.value),
      status: aggregate?.status ?? 'empty',
      membersWithValue: aggregate?.membersWithValue,
      memberCount: aggregate?.memberCount,
      firstMemberMissing: memberValues !== undefined && firstKey !== undefined && memberValues.get(firstKey) === undefined,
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
  /** The report's series; absent: the author's default, else `resolveDefaultSeriesId`. */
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
