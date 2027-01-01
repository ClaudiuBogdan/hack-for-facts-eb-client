import type { GroupAggregate } from '@/lib/map-series/group-aggregate'
import type { MapSupportedSeries } from '@/schemas/advanced-map-analytics'
import { MIN_VALUES } from '../stats/stats'
import { placesOnMap } from './report-model'

/**
 * What the Analysis report reads, the same from either host: the public page builds it from its `MapViewerModel`, the
 * editor from its workspace state. Plain values only, no model and no React, so the report never knows which host it
 * is in. Adapters turn each host's state into this once per change of the data.
 */

export type ReportDomain = 'uat' | 'group'

export interface ReportSeries {
  readonly id: string
  readonly label: string
  /** As the map and the table write it, after the editor's unit overrides (`displayUnitOverridesBySeriesId`). */
  readonly unit: string | undefined
  /** Whether the series has a value per UAT (or county) or per group of the active set. */
  readonly domain: ReportDomain
  /** A group series': the group set its groups are of. Two group series compare only within one set. */
  readonly groupWorkspaceId?: string
  /** The period as the head line writes it („2025”); absent when the series has none to tell. */
  readonly period?: string
  readonly definition: MapSupportedSeries
}

/** A series' values as numbers, ascending, each with its key (a SIRUTA code or a group id). */
export interface ReportVector {
  readonly keys: readonly string[]
  readonly values: Float64Array
}

/** A place's name and county, for the lists. */
export interface ReportPlace {
  readonly name: string
  readonly county: string
}

/** The map's colours for the analysed series, for the band under the histogram. */
export type ClassBand =
  /** Discrete classes with their bounds (`max` null: no upper bound). */
  | { readonly kind: 'classes'; readonly classes: readonly { readonly id: string; readonly min: number; readonly max: number | null; readonly color: string; readonly label: string }[] }
  /** A colour ramp, linear in the value between `min` and `max`, flat beyond them. */
  | { readonly kind: 'ramp'; readonly min: number; readonly max: number; readonly colors: readonly string[] }
  | { readonly kind: 'none' }

export interface ReportGroupMember {
  readonly key: string
  readonly value: number | undefined
}

export interface ReportGroupRow {
  readonly id: string
  readonly label: string
  /** The group's value as the map shows it: the members' sum, the server's per-inhabitant value, or none. */
  readonly value: number | undefined
  readonly status: GroupAggregate['status']
  readonly membersWithValue: number | undefined
  readonly memberCount: number | undefined
  /**
   * The group's first member (its primary one, else the first in its saved order) has no value in the members' series:
   * a grouped series made with `first` then shows another member's value.
   */
  readonly firstMemberMissing?: boolean
  /** The members, with the value each has in the series the group is made from; the largest first, those without last. */
  readonly members: readonly ReportGroupMember[]
}

/**
 * The per-UAT series a group's members are read from (`memberSeriesIdOf`), with its values: the analysed series itself,
 * or a grouped series' source, which the map need not offer (a source switched off is still read, as the table reads it).
 */
export interface ReportMemberSeries extends ReportSeries {
  readonly vector: ReportVector
}

export interface MapAnalysisInput {
  /** The series a reader may choose, in the settings panel's order. */
  readonly series: readonly ReportSeries[]
  /** The series the map shows; the report opens on it unless it has too few values (`resolveDefaultSeriesId`). */
  readonly activeSeriesId?: string
  /**
   * Every choosable series' values **before value filters**: the report describes the whole series, as the table does.
   * A value for a code that is not one of the map's places (`uatMeta`) is left out of the report.
   */
  readonly vectors: ReadonlyMap<string, ReportVector>
  /** The map's places by SIRUTA code (or county code on a county map); its size is the count „din N” is out of. */
  readonly uatMeta: ReadonlyMap<string, ReportPlace>
  /** Absent: the places are UATs. A county map counts in counties. */
  readonly placeKind?: 'uat' | 'county'
  /**
   * The map's active group set, its rows built for the analysed series (values and counts from the host's own group
   * aggregates, `aggregateGroupMembers` and the server's group values, never recomputed). Absent: no active set.
   */
  readonly groups?: {
    readonly workspaceLabel: string
    readonly rows: readonly ReportGroupRow[]
    /** The members' series, when the analysed series has one; kept the same object while its values are. */
    readonly member?: ReportMemberSeries
  }
  /** The map's colours for the analysed series. */
  readonly classBand: ClassBand
  /** The map has value filters on: the head says they do not apply here. */
  readonly hasValueFilters: boolean
  /** The series the API refuses to give values for: the report says so, never that they have none. */
  readonly refusedSeriesIds?: ReadonlySet<string>
  /** The source line, as the map's own source note writes it. */
  readonly sourceLabel: string
}

/** What the default series is chosen from: the choosable series, their values, the active one, and the map's places. */
export type ReportSeriesChoice = Pick<MapAnalysisInput, 'series' | 'vectors' | 'activeSeriesId'> & { readonly uatMeta: ReadonlyMap<string, unknown> }

/**
 * The series the report opens on when the reader chose none: the author's default when it is on the map; else the map's
 * active series, unless it has fewer than `MIN_VALUES` values (a group series of four groups); then the choosable series
 * with the most values. A tie keeps the active series, else the first in the list. A per-UAT series counts only the
 * values of the map's places (`placesOnMap`), as the report analyses them.
 */
export function resolveDefaultSeriesId(input: ReportSeriesChoice, authorDefault?: string): string | undefined {
  const { series, vectors, activeSeriesId, uatMeta } = input
  if (authorDefault !== undefined && series.some((entry) => entry.id === authorDefault)) return authorDefault
  const domains = new Map(series.map((entry) => [entry.id, entry.domain]))
  const countOf = (id: string) => {
    const vector = vectors.get(id)
    if (!vector) return 0
    return (domains.get(id) === 'uat' ? placesOnMap(vector, uatMeta) : vector).values.length
  }
  const active = series.find((entry) => entry.id === activeSeriesId)
  if (active && countOf(active.id) >= MIN_VALUES) return active.id
  let fullest = active
  for (const entry of series) {
    if (fullest === undefined || countOf(entry.id) > countOf(fullest.id)) fullest = entry
  }
  return fullest?.id
}

/**
 * The series the report analyses: the reader's choice when it is on the map, else `resolveDefaultSeriesId`. A host
 * builds the input's class band and group rows for this series, so it calls this with the same arguments as the report.
 */
export function resolveReportSeriesId(input: ReportSeriesChoice, readerSeriesId: string | undefined, authorDefault?: string): string | undefined {
  if (readerSeriesId !== undefined && input.series.some((entry) => entry.id === readerSeriesId)) return readerSeriesId
  return resolveDefaultSeriesId(input, authorDefault)
}
