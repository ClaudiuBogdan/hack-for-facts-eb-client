import { useMemo } from 'react'
import { resolveSeriesDisplayLabel, resolveSeriesDisplayUnit } from '@/components/maps/advanced-map-analytics/advanced-map-analytics-series-utils'
import {
  resolveReportSeriesId,
  type ClassBand,
  type MapAnalysisInput,
  type ReportMemberSeries,
  type ReportPlace,
  type ReportSeries,
  type ReportVector,
} from '@/features/map-analysis/model/input'
import { buildGroupRows, buildReportVector, EMPTY_VECTOR, memberSeriesIdOf, numbersByKey } from '@/features/map-analysis/model/report-model'
import { mapDecimalToRenderNumber } from '@/lib/map-series/decimal'
import type { MapSeriesDomainCache, MapSeriesVectorCache } from '@/lib/map-series/interfaces'
import type { AdvancedMapAnalyticsUrlState } from '@/schemas/advanced-map-analytics'
import { mapViewerSource } from './map-viewer-source'
import { seriesPeriodText } from './map-viewer-series-period'
import { buildLegendScale } from '../map/map-viewer-layers'
import { modelColouringGroupWorkspace, resolveViewerActiveSeriesId, selectChoosableSeries, selectViewSeries, type MapViewerModel } from './map-viewer-model'
import type { MapViewerUatName } from './map-viewer-uat-names'

/**
 * The public page's adapter for the Analysis report: the viewer's model (`MapViewerModel`, the same public read and
 * values the map and the table show) turned into a `MapAnalysisInput` for the model's active series, which the page
 * makes the analysed one (`resolveAnalysisSeriesId`).
 *
 * - The values are those **before value filters** (`unfilteredValuesBySeriesId`), as the table reads them.
 * - The units are the table's and the legend's (`model.series`), the period the title card's (`seriesPeriodText`).
 * - The group rows take each group's value and counts from the model (`groupAggregates`: `aggregateGroupMembers`, and
 *   the server's value for a per-inhabitant group), never recomputed.
 * - The class band is the legend's own source (`buildLegendScale`, or the bins preset's classes), and only when the map
 *   colours the analysed values at their own level (per UAT, or per group).
 * - A grouped series' members are read from its source, whether or not the map offers that source, as the table does.
 */

type RawVector = ReadonlyMap<string, string | undefined>

/** One sorted vector per series' values object: a render with the same values reuses it, so the report's memos hold. */
const vectorCache = new WeakMap<RawVector, ReportVector>()

export function reportVectorOf(raw: RawVector | undefined): ReportVector {
  if (!raw) return EMPTY_VECTOR
  const cached = vectorCache.get(raw)
  if (cached) return cached
  const vector = buildReportVector(raw)
  vectorCache.set(raw, vector)
  return vector
}

/** The series a reader may choose, as the settings panel lists them, each with its unit, domain and period. */
export function reportSeriesOf({
  series,
  domainsBySeriesId,
  allSeries,
}: {
  readonly series: MapViewerModel['series']
  readonly domainsBySeriesId: MapSeriesDomainCache
  readonly allSeries: AdvancedMapAnalyticsUrlState['series']
}): ReportSeries[] {
  return series.map((entry) => {
    const known = domainsBySeriesId.get(entry.id)
    const domain = known?.type ?? (entry.definition.type === 'map-grouped-value-series' ? 'group' : 'uat')
    const period = seriesPeriodText(entry.id, allSeries)
    const groupWorkspaceId = domain === 'group' ? (known?.type === 'group' ? known.groupWorkspaceId : entry.definition.groupWorkspaceId?.trim() || undefined) : undefined
    return {
      id: entry.id,
      label: entry.label,
      unit: entry.unit?.trim() || undefined,
      domain: domain === 'group' ? 'group' : 'uat',
      ...(groupWorkspaceId ? { groupWorkspaceId } : {}),
      ...(period ? { period } : {}),
      definition: entry.definition,
    }
  })
}

export function reportVectorsOf(series: readonly Pick<ReportSeries, 'id'>[], valuesBySeriesId: MapSeriesVectorCache): Map<string, ReportVector> {
  return new Map(series.map((entry) => [entry.id, reportVectorOf(valuesBySeriesId.get(entry.id))]))
}

export function reportPlacesOf(names: ReadonlyMap<string, MapViewerUatName>): Map<string, ReportPlace> {
  return new Map([...names].map(([code, name]) => [code, { name: name.uatName, county: name.countyName }]))
}

/**
 * The colours the map gives its active series, from the legend's own source (the bins preset's classes, or its ramp).
 * None when the map colours another level than the analysed values': a per-UAT series of the active set colours each
 * group by its total, so no colour on the band is a UAT's own.
 */
export function buildMapClassBand(
  model: Pick<MapViewerModel, 'status' | 'activeSeriesId' | 'bins' | 'valuesBySiruta' | 'groupAggregates' | 'activeGroupWorkspace' | 'series'>,
  analysedDomain: ReportSeries['domain'] | undefined,
): ClassBand {
  if (model.status !== 'ready' || model.activeSeriesId === undefined || analysedDomain === undefined) return { kind: 'none' }
  const colouredBy = (modelColouringGroupWorkspace(model)?.groups.length ?? 0) > 0 ? 'group' : 'uat'
  if (colouredBy !== analysedDomain) return { kind: 'none' }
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

/**
 * The series a group's members are read from (`memberSeriesIdOf`): the analysed series itself, or a grouped series'
 * source, which the map may not offer (switched off) but whose values it has, as the table reads them. Its unit is its
 * display unit, else the analysed series'.
 */
export function reportMemberSeriesOf({
  analysed,
  series,
  vectors,
  allSeries,
  unfilteredValuesBySeriesId,
  unitsBySeriesId,
}: {
  readonly analysed: ReportSeries | undefined
  readonly series: readonly ReportSeries[]
  readonly vectors: ReadonlyMap<string, ReportVector>
  readonly allSeries: AdvancedMapAnalyticsUrlState['series']
  readonly unfilteredValuesBySeriesId: MapSeriesVectorCache
  readonly unitsBySeriesId: ReadonlyMap<string, string | undefined> | undefined
}): ReportMemberSeries | undefined {
  const id = analysed ? memberSeriesIdOf(analysed) : undefined
  if (id === undefined) return undefined
  const vector = vectors.get(id) ?? reportVectorOf(unfilteredValuesBySeriesId.get(id))
  const offered = series.find((entry) => entry.id === id)
  if (offered) return { ...offered, vector }
  const definition = allSeries.find((entry) => entry.id === id)
  if (!definition) return undefined
  const unit = resolveSeriesDisplayUnit(definition, new Map(unitsBySeriesId ?? []))?.trim() || analysed?.unit
  return { id, label: resolveSeriesDisplayLabel(definition), unit, domain: 'uat', definition, vector }
}

/** The map's active group set, one row per group for the model's active series, its members read from `member`. */
export function reportGroupsOf(model: Pick<MapViewerModel, 'activeGroupWorkspace' | 'groupAggregates'>, member: ReportMemberSeries | undefined): MapAnalysisInput['groups'] {
  const workspace = model.activeGroupWorkspace
  if (!workspace || workspace.groups.length === 0) return undefined
  const rows = buildGroupRows({ activeGroupWorkspace: workspace, groupAggregates: model.groupAggregates }, member ? numbersByKey(member.vector) : undefined)
  return { workspaceLabel: workspace.label, rows, ...(member ? { member } : {}) }
}

/** The series the map shows for an address's `series` (the model's own rule): the asked one, else the saved one. */
export function mapSeriesIdOf(mapState: Pick<AdvancedMapAnalyticsUrlState, 'series' | 'activeGroupWorkspaceId' | 'activeSeriesId'>, requestedSeriesId: string | undefined): string | undefined {
  return resolveViewerActiveSeriesId({
    viewSeries: selectViewSeries(mapState.series, mapState.activeGroupWorkspaceId),
    choosableSeries: selectChoosableSeries(mapState.series, mapState.activeGroupWorkspaceId),
    savedActiveSeriesId: mapState.activeSeriesId,
    requestedSeriesId,
  })
}

/**
 * The series the Analysis view shows, which the page then makes its active series (so the map, the table and the report
 * agree): the address's `series` when the reader may choose it; else the report's default rule — the author's default,
 * else the map's own series unless it has fewer than 8 values, else the fullest (`resolveReportSeriesId`). The map's
 * own series is the saved one, never the model's active one, so the answer does not depend on itself. Values count
 * only for the map's places (`names`, the report's own), as the report counts them.
 *
 * Undefined until the values and the names are in: a count read while some series are still loading could pick a
 * series and then another one.
 */
export function resolveAnalysisSeriesId(
  model: MapViewerModel,
  requestedSeriesId: string | undefined,
  names: { readonly ready: boolean; readonly metadata: ReadonlyMap<string, unknown> },
): string | undefined {
  if (model.status !== 'ready' || !names.ready) return undefined
  const series = reportSeriesOf({ series: model.series, domainsBySeriesId: model.tableData.domainsBySeriesId, allSeries: model.mapState.series })
  const vectors = reportVectorsOf(series, model.tableData.unfilteredValuesBySeriesId)
  return resolveReportSeriesId(
    { series, vectors, activeSeriesId: mapSeriesIdOf(model.mapState, undefined), uatMeta: names.metadata },
    requestedSeriesId,
    model.mapState.analysisReport.defaultSeriesId,
  )
}

/**
 * The report's input for the model's active series. Every part keeps its identity from one render to the next until
 * its own data changes (the report's statistics and canvases are memoised on them).
 */
export function useMapAnalysisInput(model: MapViewerModel, names: ReadonlyMap<string, MapViewerUatName>): MapAnalysisInput {
  const { refusedSeriesIds, series: modelSeries, activeGroupWorkspace, groupAggregates, status, activeSeriesId, bins, valuesBySiruta } = model
  const { domainsBySeriesId, unfilteredValuesBySeriesId } = model.tableData
  const allSeries = model.mapState.series
  const series = useMemo(() => reportSeriesOf({ series: modelSeries, domainsBySeriesId, allSeries }), [allSeries, domainsBySeriesId, modelSeries])
  const vectors = useMemo(() => reportVectorsOf(series, unfilteredValuesBySeriesId), [series, unfilteredValuesBySeriesId])
  const uatMeta = useMemo(() => reportPlacesOf(names), [names])

  const unitsBySeriesId = model.tableData.unitsBySeriesId
  const analysed = series.find((entry) => entry.id === activeSeriesId)
  const member = useMemo(
    () => reportMemberSeriesOf({ analysed, series, vectors, allSeries, unfilteredValuesBySeriesId, unitsBySeriesId }),
    [allSeries, analysed, series, unfilteredValuesBySeriesId, unitsBySeriesId, vectors],
  )
  const groups = useMemo(() => reportGroupsOf({ activeGroupWorkspace, groupAggregates }, member), [activeGroupWorkspace, groupAggregates, member])
  const analysedDomain = analysed?.domain
  const classBand = useMemo(
    () => buildMapClassBand({ status, activeSeriesId, bins, valuesBySiruta, groupAggregates, activeGroupWorkspace, series: modelSeries }, analysedDomain),
    [activeGroupWorkspace, activeSeriesId, analysedDomain, bins, groupAggregates, modelSeries, status, valuesBySiruta],
  )

  const placeKind = model.mapViewType === 'County' ? 'county' : 'uat'
  const hasValueFilters = model.mapState.valueFilters.rules.some((rule) => rule.enabled)
  const sourceLabel = mapViewerSource(model).text
  return useMemo<MapAnalysisInput>(
    () => ({ series, activeSeriesId, vectors, uatMeta, placeKind, groups, classBand, hasValueFilters, refusedSeriesIds, sourceLabel }),
    [activeSeriesId, classBand, groups, hasValueFilters, placeKind, refusedSeriesIds, series, sourceLabel, uatMeta, vectors],
  )
}
