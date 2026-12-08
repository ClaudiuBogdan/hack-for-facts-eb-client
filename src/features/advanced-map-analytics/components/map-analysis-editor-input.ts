import { useMemo } from 'react';
import {
  resolveSeriesDisplayLabel,
  resolveSeriesDisplayUnit,
} from '@/components/maps/advanced-map-analytics/advanced-map-analytics-series-utils';
import { getHeatmapColor } from '@/components/maps/utils';
import type { MapAnalysisReader } from '@/features/map-analysis/components/map-analysis-report';
import { parseUnusualK, resolveUnusualK } from '@/features/map-analysis/components/unusual-k';
import {
  resolveReportSeriesId,
  type ClassBand,
  type MapAnalysisInput,
  type ReportMemberSeries,
  type ReportPlace,
  type ReportSeries,
  type ReportVector,
} from '@/features/map-analysis/model/input';
import {
  buildGroupRows,
  buildReportVector,
  EMPTY_VECTOR,
  memberSeriesIdOf,
  numbersByKey,
  parseReportSearch,
  SCALE_KEY,
  SERIES_KEY,
  VERSUS_KEY,
  withReportSearch,
} from '@/features/map-analysis/model/report-model';
import { buildGroupAggregates } from '@/features/map-viewer/model/map-viewer-model';
import { seriesPeriodText } from '@/features/map-viewer/model/map-viewer-series-period';
import { seriesSourceText } from '@/features/map-viewer/model/map-viewer-source';
import { mapDecimalToRenderNumber } from '@/lib/map-series/decimal';
import type { FinancialMapGroupValuesBySeriesId } from '@/lib/map-series/financial-groups';
import type { MapSeriesDomainCache, MapSeriesVectorCache } from '@/lib/map-series/interfaces';
import type {
  AdvancedMapAnalyticsBinsPreset,
  AnalysisReportSettings,
  MapGroupWorkspace,
  MapSupportedSeries,
} from '@/schemas/advanced-map-analytics';

/**
 * The editor's adapter for the Analysis report: the workspace's series data turned into a `MapAnalysisInput` for the
 * analysed series, which a reader may choose apart from the map's active series (`aSeries` in the editor's address).
 *
 * - The values are those **before value filters**, as the table's are.
 * - The units are the table's: the data's, under the editor's unit overrides (`displayUnitOverridesBySeriesId`).
 * - The group rows are the analysed series' own, by the public page's rule (`buildGroupAggregates`:
 *   `aggregateGroupMembers`, and the server's value for a per-inhabitant group). The server has those values only for
 *   the map's active series, so another per-inhabitant series shows its groups as not added up.
 * - The class band is the map's colours, so only when the analysed series is the one the map shows, and the map colours
 *   it at its own level (per UAT, or per group: `coloursGroups`).
 * - A grouped series' members are read from its source, whether or not readers may choose that source.
 */

type RawVector = ReadonlyMap<string, string | undefined>;

/** The reader's unusual rule in the editor's address (the series, „față de" and scale keys are the report model's). */
const K_KEY = 'aK';

/**
 * One sorted vector per values object: renders that leave the values alone (a reader's choice, a hover, another view's
 * state) reuse it, so the report's statistics hold. An edit makes the series data hook build new values objects, so
 * every vector is built again once per edit.
 */
const vectorCache = new WeakMap<RawVector, ReportVector>();

export function editorReportVectorOf(raw: RawVector | undefined): ReportVector {
  if (!raw) return EMPTY_VECTOR;
  const cached = vectorCache.get(raw);
  if (cached) return cached;
  const vector = buildReportVector(raw);
  vectorCache.set(raw, vector);
  return vector;
}

/** Each series' unit as the map, the table and the tooltips write it. */
export function editorDisplayUnitsOf(params: {
  readonly allSeries: readonly MapSupportedSeries[];
  readonly unitsBySeriesId: Map<string, string | undefined>;
  readonly displayUnitOverridesBySeriesId?: Map<string, string | null>;
}): Map<string, string | undefined> {
  return new Map(
    params.allSeries.map((series) => [
      series.id,
      resolveSeriesDisplayUnit(series, params.unitsBySeriesId, params.displayUnitOverridesBySeriesId),
    ])
  );
}

/** The series a reader may choose, as the public page offers them (`selectChoosableSeries`), in the map's order. */
export function editorReportSeriesOf(params: {
  readonly choosableSeries: readonly MapSupportedSeries[];
  readonly allSeries: readonly MapSupportedSeries[];
  readonly displayUnitsBySeriesId: ReadonlyMap<string, string | undefined>;
  readonly domainsBySeriesId: MapSeriesDomainCache;
}): ReportSeries[] {
  return params.choosableSeries.map((series) => {
    const known = params.domainsBySeriesId.get(series.id);
    const domain = known?.type ?? (series.type === 'map-grouped-value-series' ? 'group' : 'uat');
    const period = seriesPeriodText(series.id, params.allSeries);
    const groupWorkspaceId =
      domain === 'group'
        ? known?.type === 'group'
          ? known.groupWorkspaceId
          : series.groupWorkspaceId?.trim() || undefined
        : undefined;
    return {
      id: series.id,
      label: resolveSeriesDisplayLabel(series),
      unit: params.displayUnitsBySeriesId.get(series.id),
      domain: domain === 'group' ? 'group' : 'uat',
      ...(groupWorkspaceId ? { groupWorkspaceId } : {}),
      ...(period ? { period } : {}),
      definition: series,
    };
  });
}

export function editorReportVectorsOf(
  series: readonly Pick<ReportSeries, 'id'>[],
  unfilteredValuesBySeriesId: MapSeriesVectorCache
): Map<string, ReportVector> {
  return new Map(series.map((entry) => [entry.id, editorReportVectorOf(unfilteredValuesBySeriesId.get(entry.id))]));
}

export function editorReportPlacesOf(
  metadata: ReadonlyMap<string, { readonly uatName: string; readonly countyName: string }>
): Map<string, ReportPlace> {
  return new Map([...metadata].map(([code, entry]) => [code, { name: entry.uatName, county: entry.countyName }]));
}

/**
 * The series a group's members are read from (`memberSeriesIdOf`): the analysed series itself, or a grouped series'
 * source, which readers may not be offered (switched off) but whose values the editor has. Its unit is its display unit.
 */
export function editorReportMemberSeriesOf(params: {
  readonly analysed: ReportSeries | undefined;
  readonly series: readonly ReportSeries[];
  readonly allSeries: readonly MapSupportedSeries[];
  readonly unfilteredValuesBySeriesId: MapSeriesVectorCache;
  readonly displayUnitsBySeriesId: ReadonlyMap<string, string | undefined>;
}): ReportMemberSeries | undefined {
  const id = params.analysed ? memberSeriesIdOf(params.analysed) : undefined;
  if (id === undefined) return undefined;
  const vector = editorReportVectorOf(params.unfilteredValuesBySeriesId.get(id));
  const offered = params.series.find((entry) => entry.id === id);
  if (offered) return { ...offered, vector };
  const definition = params.allSeries.find((entry) => entry.id === id);
  if (!definition) return undefined;
  return {
    id,
    label: resolveSeriesDisplayLabel(definition),
    unit: params.displayUnitsBySeriesId.get(id) ?? params.analysed?.unit,
    domain: 'uat',
    definition,
    vector,
  };
}

/** The map's active group set, one row per group for the analysed series. */
export function editorReportGroupsOf(params: {
  readonly workspace: MapGroupWorkspace | undefined;
  readonly analysed: ReportSeries | undefined;
  readonly member: ReportMemberSeries | undefined;
  readonly allSeries: readonly MapSupportedSeries[];
  readonly unfilteredValuesBySeriesId: MapSeriesVectorCache;
  readonly displayUnitsBySeriesId: ReadonlyMap<string, string | undefined>;
  readonly domainsBySeriesId: MapSeriesDomainCache;
  readonly groupValuesBySeriesId: FinancialMapGroupValuesBySeriesId | undefined;
}): MapAnalysisInput['groups'] {
  const { workspace, analysed } = params;
  if (!workspace || workspace.groups.length === 0) return undefined;
  const groupAggregates = buildGroupAggregates({
    workspace,
    seriesById: new Map(params.allSeries.map((series) => [series.id, series])),
    unfilteredValuesBySeriesId: params.unfilteredValuesBySeriesId,
    unitsBySeriesId: params.displayUnitsBySeriesId,
    groupValuesBySeriesId: params.groupValuesBySeriesId ?? new Map(),
    activeSeries: analysed?.definition,
    domainsBySeriesId: params.domainsBySeriesId,
  });
  const { member } = params;
  const rows = buildGroupRows(
    { activeGroupWorkspace: workspace, groupAggregates },
    member ? numbersByKey(member.vector) : undefined
  );
  return { workspaceLabel: workspace.label, rows, ...(member ? { member } : {}) };
}

/** What the editor colours its active series with: the bins preset's classes, or the ramp the fill normalises on. */
export interface EditorClassBandSource {
  readonly binsCanApply: boolean;
  readonly activeBinsPreset: Pick<AdvancedMapAnalyticsBinsPreset, 'config'> | undefined;
  /** The fill's range (`getMapDecimalRange` at the preset's percentiles), not the legend's min and max. */
  readonly colorRangeMin: string;
  readonly colorRangeMax: string;
  /** The map has a value to colour. */
  readonly hasValues: boolean;
  /** The map colours its groups (render units), not each UAT: the band fits only a series of groups. */
  readonly coloursGroups: boolean;
}

const FALLBACK_GRADIENT = { startColor: '#fff7bc', endColor: '#d7301f' };
const HEATMAP_STOPS = 11;

export function buildEditorClassBand(source: Omit<EditorClassBandSource, 'coloursGroups'>): ClassBand {
  const config = source.activeBinsPreset?.config;
  if (source.binsCanApply) {
    const classes = (config?.bins ?? [])
      .filter((bin) => !bin.disabled)
      .map((bin) => ({ id: bin.id, min: bin.min, max: bin.max, color: bin.color, label: bin.label }));
    return classes.length > 0 ? { kind: 'classes', classes } : { kind: 'none' };
  }
  if (!source.hasValues) return { kind: 'none' };
  const min = mapDecimalToRenderNumber(source.colorRangeMin);
  const max = mapDecimalToRenderNumber(source.colorRangeMax);
  if (min === undefined || max === undefined || !(max > min)) return { kind: 'none' };
  if (config?.intervalMode === 'continuous') {
    const gradient = config.gradient ?? FALLBACK_GRADIENT;
    return { kind: 'ramp', min, max, colors: [gradient.startColor, gradient.endColor] };
  }
  return {
    kind: 'ramp',
    min,
    max,
    colors: Array.from({ length: HEATMAP_STOPS }, (_, index) => getHeatmapColor(index / (HEATMAP_STOPS - 1))),
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// The reader's choices, in the editor's address
// ---------------------------------------------------------------------------------------------------------------------

type Search = Readonly<Record<string, unknown>>;

/** `aK`: a number from 1 to 6 in steps of 0.5 (the router reads `aK=2.5` as a number). */
function readK(value: unknown): number | undefined {
  if (typeof value === 'number' && !Number.isFinite(value)) return undefined;
  if (typeof value !== 'number' && typeof value !== 'string') return undefined;
  return parseUnusualK(String(value));
}

/** Never throws: a missing or bad value is the default. */
export function parseEditorAnalysisReader(search: Search): MapAnalysisReader {
  const { seriesId, versusId, scale } = parseReportSearch(search);
  return { seriesId, versusId, scale, k: readK(search[K_KEY]) };
}

/**
 * The previous search with the reader's changes, every other key kept. A new series drops the scale chosen for the
 * last one; the author's k chosen again removes the key.
 */
export function withEditorAnalysisReader(
  previous: Search,
  next: Partial<MapAnalysisReader>,
  { authorK }: { readonly authorK: number | undefined }
): Record<string, unknown> {
  const current = parseEditorAnalysisReader(previous);
  const seriesChanged = 'seriesId' in next && next.seriesId !== current.seriesId;
  const k = 'k' in next ? next.k : current.k;
  return {
    ...withReportSearch(previous, {
      seriesId: 'seriesId' in next ? next.seriesId : current.seriesId,
      versusId: 'versusId' in next ? next.versusId : current.versusId,
      scale: 'scale' in next ? next.scale : seriesChanged ? undefined : current.scale,
    }),
    [K_KEY]: k === undefined || k === resolveUnusualK(undefined, authorK) ? undefined : k,
  };
}

/**
 * The search without the reader's keys that override a default the author has just changed, so the new default shows
 * at once (in the editor the author is the reader): a new default series drops `aSeries` and the scale chosen for that
 * series, a new „față de" `aVs`, a new rule `aK`. Undefined when no such key is in the search.
 */
export function withoutReaderKeysForNewDefaults(
  previous: Search,
  before: AnalysisReportSettings,
  after: AnalysisReportSettings
): Record<string, unknown> | undefined {
  const dropped = [
    ...(before.defaultSeriesId !== after.defaultSeriesId ? [SERIES_KEY, SCALE_KEY] : []),
    ...(before.defaultVersusId !== after.defaultVersusId ? [VERSUS_KEY] : []),
    ...(before.unusualK !== after.unusualK ? [K_KEY] : []),
  ].filter((key) => previous[key] !== undefined);
  if (dropped.length === 0) return undefined;
  return { ...previous, ...Object.fromEntries(dropped.map((key) => [key, undefined])) };
}

/** The reader's choices, the same object until one of them changes. */
export function useEditorAnalysisReader(search: Search): MapAnalysisReader {
  const { seriesId, versusId, scale, k } = parseEditorAnalysisReader(search);
  return useMemo(() => ({ seriesId, versusId, scale, k }), [k, scale, seriesId, versusId]);
}

// ---------------------------------------------------------------------------------------------------------------------
// The input
// ---------------------------------------------------------------------------------------------------------------------

export interface MapAnalysisEditorSources {
  /**
   * The series a reader may choose, as on the public page (`selectChoosableSeries`): the active group set's and those
   * of no set, so the author sees, and sets defaults among, what readers get. Kept the same array until the map changes.
   */
  readonly choosableSeries: readonly MapSupportedSeries[];
  readonly allSeries: readonly MapSupportedSeries[];
  readonly activeSeriesId: string | undefined;
  readonly unfilteredValuesBySeriesId: MapSeriesVectorCache;
  readonly domainsBySeriesId: MapSeriesDomainCache;
  readonly unitsBySeriesId: Map<string, string | undefined>;
  readonly displayUnitOverridesBySeriesId?: Map<string, string | null>;
  readonly groupValuesBySeriesId?: FinancialMapGroupValuesBySeriesId;
  readonly activeGroupWorkspace: MapGroupWorkspace | undefined;
  readonly uatMetadataBySirutaCode: ReadonlyMap<string, { readonly uatName: string; readonly countyName: string }>;
  readonly mapViewType: 'UAT' | 'County';
  readonly hasValueFilters: boolean;
  readonly classBand: EditorClassBandSource;
}

/**
 * The report's input for the series `resolveReportSeriesId` picks from the reader's choice and the author's default.
 * Every part keeps its identity until its own data changes; each vector keeps it while its values do.
 */
export function useMapAnalysisEditorInput(
  sources: MapAnalysisEditorSources,
  readerSeriesId: string | undefined,
  authorDefaultSeriesId: string | undefined
): MapAnalysisInput {
  const {
    choosableSeries,
    allSeries,
    activeSeriesId,
    unfilteredValuesBySeriesId,
    domainsBySeriesId,
    unitsBySeriesId,
    displayUnitOverridesBySeriesId,
    groupValuesBySeriesId,
    activeGroupWorkspace,
    uatMetadataBySirutaCode,
    mapViewType,
    hasValueFilters,
  } = sources;
  const { binsCanApply, activeBinsPreset, colorRangeMin, colorRangeMax, hasValues, coloursGroups } = sources.classBand;

  const displayUnitsBySeriesId = useMemo(
    () => editorDisplayUnitsOf({ allSeries, unitsBySeriesId, displayUnitOverridesBySeriesId }),
    [allSeries, displayUnitOverridesBySeriesId, unitsBySeriesId]
  );
  const series = useMemo(
    () => editorReportSeriesOf({ choosableSeries, allSeries, displayUnitsBySeriesId, domainsBySeriesId }),
    [allSeries, choosableSeries, displayUnitsBySeriesId, domainsBySeriesId]
  );
  const vectors = useMemo(
    () => editorReportVectorsOf(series, unfilteredValuesBySeriesId),
    [series, unfilteredValuesBySeriesId]
  );
  const uatMeta = useMemo(() => editorReportPlacesOf(uatMetadataBySirutaCode), [uatMetadataBySirutaCode]);

  const analysedId = resolveReportSeriesId({ series, vectors, activeSeriesId, uatMeta }, readerSeriesId, authorDefaultSeriesId);
  const analysed = series.find((entry) => entry.id === analysedId);
  const member = useMemo(
    () => editorReportMemberSeriesOf({ analysed, series, allSeries, unfilteredValuesBySeriesId, displayUnitsBySeriesId }),
    [allSeries, analysed, displayUnitsBySeriesId, series, unfilteredValuesBySeriesId]
  );
  const groups = useMemo(
    () =>
      editorReportGroupsOf({
        workspace: activeGroupWorkspace,
        analysed,
        member,
        allSeries,
        unfilteredValuesBySeriesId,
        displayUnitsBySeriesId,
        domainsBySeriesId,
        groupValuesBySeriesId,
      }),
    [
      activeGroupWorkspace,
      allSeries,
      analysed,
      displayUnitsBySeriesId,
      domainsBySeriesId,
      groupValuesBySeriesId,
      member,
      unfilteredValuesBySeriesId,
    ]
  );
  // The map's colours fit the values analysed only for the series it shows, coloured at that series' own level.
  const isActive =
    analysedId !== undefined && analysedId === activeSeriesId && (analysed?.domain === 'group') === coloursGroups;
  const classBand = useMemo<ClassBand>(
    () =>
      isActive
        ? buildEditorClassBand({ binsCanApply, activeBinsPreset, colorRangeMin, colorRangeMax, hasValues })
        : { kind: 'none' },
    [activeBinsPreset, binsCanApply, colorRangeMax, colorRangeMin, hasValues, isActive]
  );
  const placeKind = mapViewType === 'County' ? 'county' : 'uat';
  const sourceLabel = seriesSourceText(analysedId, allSeries);

  return useMemo<MapAnalysisInput>(
    () => ({ series, activeSeriesId, vectors, uatMeta, placeKind, groups, classBand, hasValueFilters, sourceLabel }),
    [activeSeriesId, classBand, groups, hasValueFilters, placeKind, series, sourceLabel, uatMeta, vectors]
  );
}
