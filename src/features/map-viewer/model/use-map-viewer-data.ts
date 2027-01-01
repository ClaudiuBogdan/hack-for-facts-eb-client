import { useMemo, useSyncExternalStore } from 'react';
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import {
  resolveSeriesDisplayLabel,
  resolveSeriesDisplayUnit,
} from '@/components/maps/advanced-map-analytics/advanced-map-analytics-series-utils';
import type { AdvancedMapAnalyticsMapDetail } from '@/features/advanced-map-analytics/api/schemas';
import { isPublicMapGone } from '@/features/advanced-map-analytics/hooks/public-map-read';
import { isUntitledMap } from '@/features/maps-hub/utils/maps-format';
import { useAdvancedMapAnalyticsPublicMapQuery } from '@/features/advanced-map-analytics/hooks/use-advanced-map-analytics';
import { useUploadedMapDatasetPayloads } from '@/features/advanced-map-analytics/hooks/use-uploaded-map-dataset-payloads';
import { applyMapRuntimeConfig } from '@/features/advanced-map-analytics/map-runtime-config';
import { useOptionalUser } from '@/lib/auth';
import { useAdvancedMapAnalyticsBins } from '@/hooks/useAdvancedMapAnalyticsBins';
import {
  advancedMapAnalyticsSeriesDataQueryOptions,
  useAdvancedMapAnalyticsSeriesData,
} from '@/hooks/useAdvancedMapAnalyticsSeriesData';
import { geoJsonQueryOptions, type MapViewType } from '@/hooks/useGeoJson';
import { matchesFinancialMapGroups } from '@/lib/map-series/financial-groups';
import { buildRemoteGroupedSeriesState, getRemoteGroupedSeriesHash } from '@/lib/map-series/grouped-series-request';
import { refusedSeriesIds } from '@/lib/map-series/refused-series';
import type {
  FinancialMapGroupRequest,
  GroupedSeriesDataResponse,
  MapSeriesVector,
} from '@/lib/map-series/interfaces';
import { populationSeriesInUse } from '@/lib/map-series/population';
import {
  AdvancedMapAnalyticsUrlStateSchema,
  type AdvancedMapAnalyticsUrlState,
  type MapSupportedSeries,
} from '@/schemas/advanced-map-analytics';
import {
  buildGroupAggregates,
  hideFilteredGroups,
  colouringGroupWorkspace,
  resolveViewerActiveSeriesId,
  selectChoosableSeries,
  selectViewSeries,
  type MapViewerGroupAggregate,
  type MapViewerModel,
  type MapViewerNote,
  type MapViewerOverrides,
  type MapViewerSeries,
  type MapViewerSource,
  type MapViewerTableData,
} from './map-viewer-model';
import type { MapViewerOptions } from './map-viewer-options';

type DataOverrides = Pick<
  MapViewerOverrides,
  | 'reportPeriodOverride'
  | 'selectedYearOverride'
  | 'reportTypeOverride'
  | 'normalizationOverride'
  | 'currencyOverride'
  | 'inflationAdjustedOverride'
  | 'mapNameOverride'
>;

const EMPTY_MAP_STATE = AdvancedMapAnalyticsUrlStateSchema.parse({});
const EMPTY_VECTOR: MapSeriesVector = new Map();
const NO_GROUP_AGGREGATES = new Map<string, MapViewerGroupAggregate>();
const NO_NOTES = new Map<string, MapViewerNote>();
const NO_SERIES: MapSupportedSeries[] = [];
const READ_ONLY = (): void => {};

// A key rather than the object: callers pass overrides inline, and a new object every render would recompute the map.
function dataOverridesKey(overrides: MapViewerOverrides | undefined): string {
  if (!overrides) return '{}';
  const picked: DataOverrides = {
    reportPeriodOverride: overrides.reportPeriodOverride,
    selectedYearOverride: overrides.selectedYearOverride,
    reportTypeOverride: overrides.reportTypeOverride,
    normalizationOverride: overrides.normalizationOverride,
    currencyOverride: overrides.currencyOverride,
    inflationAdjustedOverride: overrides.inflationAdjustedOverride,
    mapNameOverride: overrides.mapNameOverride,
  };
  return JSON.stringify(picked);
}

const subscribeToNothing = (): (() => void) => () => {};

/** False on the server and on the browser's hydration render; true for every other browser render. */
function useIsHydrated(): boolean {
  return useSyncExternalStore(subscribeToNothing, () => true, () => false);
}

/**
 * Whether the series-data hook would use the saved bundle rather than ask for live values. Its live query's key
 * carries the hook's own base-series hash and group requests (`advancedMapAnalyticsSeriesDataQueryOptions`), so the
 * conditions below read the hook's values, not a copy of how it makes them.
 */
export function canUseBundledValues(params: {
  readonly bundle: GroupedSeriesDataResponse | undefined;
  readonly bundledRemoteBaseSeriesHash: string | undefined;
  readonly seriesDataQueryKey: readonly unknown[];
  readonly granularity: MapViewType;
  readonly series: MapSupportedSeries[];
}): boolean {
  const { bundle } = params;
  if (!bundle) return false;
  const [, , , liveBaseSeriesHash, groupsKey] = params.seriesDataQueryKey;
  const groups = typeof groupsKey === 'string' ? (JSON.parse(groupsKey) as FinancialMapGroupRequest[]) : [];
  return liveBaseSeriesHash === params.bundledRemoteBaseSeriesHash
    && matchesFinancialMapGroups(groups, bundle.groupValues)
    && bundle.manifest.granularity === params.granularity
    && !buildRemoteGroupedSeriesState(params.series).remoteBaseSeries.some((series) => series.type === 'uploaded-map-dataset');
}

/**
 * Whether the query cache already holds every value the map needs, without fetching: the server cannot fetch them,
 * and the browser's hydration render must say what the server said.
 */
function hasCachedValues(params: {
  readonly queryClient: QueryClient;
  readonly mapState: AdvancedMapAnalyticsUrlState;
  readonly granularity: MapViewType;
  readonly authScope: string;
  readonly publicViewer: boolean;
  readonly activeSeriesId: string | undefined;
  readonly bundle: GroupedSeriesDataResponse | undefined;
  readonly bundledRemoteBaseSeriesHash: string | undefined;
}): boolean {
  const { queryClient, mapState, granularity } = params;
  const seriesDataQueryKey = advancedMapAnalyticsSeriesDataQueryOptions({
    series: mapState.series,
    granularity,
    authScope: params.authScope,
    publicViewer: params.publicViewer,
    groupWorkspaces: mapState.groupWorkspaces,
    activeGroupWorkspaceId: mapState.activeGroupWorkspaceId,
  }).queryKey;
  const valuesReady = canUseBundledValues({
    bundle: params.bundle,
    bundledRemoteBaseSeriesHash: params.bundledRemoteBaseSeriesHash,
    seriesDataQueryKey,
    granularity,
    series: mapState.series,
  }) || queryClient.getQueryData(seriesDataQueryKey) !== undefined;
  if (!valuesReady) return false;

  // The series the series-data hook loads population for: the enabled ones and those value filters read.
  const roots = new Set(mapState.series.filter((series) => series.enabled).map((series) => series.id));
  for (const rule of mapState.valueFilters.rules) {
    if (!rule.enabled) continue;
    if (rule.seriesRef.mode === 'series') roots.add(rule.seriesRef.seriesId);
    else if (params.activeSeriesId) roots.add(params.activeSeriesId);
  }
  const population = populationSeriesInUse(mapState.series, roots);
  if (population.length === 0) return true;
  if (queryClient.getQueryData(geoJsonQueryOptions(granularity).queryKey) === undefined) return false;
  // The annual population query's key in useMapPopulationSeries.
  return population.every((series) => series.datasetKey !== 'annualPopulation' || series.year === undefined
    || queryClient.getQueryData(['mapAnnualPopulation', granularity, series.year]) !== undefined);
}

/**
 * Whether the server can render the table's rows for a public map (spec §12): every value comes from the public read's
 * bundle, and none needs the population, which only the browser loads. The same conditions as the cache check the
 * model's server render makes (`hasCachedValues`), for a reader with no account (the server's). With an active series
 * from the address the series data's request is the same: the active series is always one of the enabled ones.
 */
export function canServerRenderTableRows(publicMap: AdvancedMapAnalyticsMapDetail): boolean {
  const mapState = publicMap.lastSnapshot.config;
  const granularity = mapState.mapViewType;
  const seriesDataQueryKey = advancedMapAnalyticsSeriesDataQueryOptions({
    series: mapState.series,
    granularity,
    authScope: 'anonymous',
    groupWorkspaces: mapState.groupWorkspaces,
    activeGroupWorkspaceId: mapState.activeGroupWorkspaceId,
  }).queryKey;
  const bundled = canUseBundledValues({
    bundle: publicMap.groupedSeriesData,
    bundledRemoteBaseSeriesHash: getRemoteGroupedSeriesHash(mapState.series),
    seriesDataQueryKey,
    granularity,
    series: mapState.series,
  });
  if (!bundled) return false;
  const roots = new Set(mapState.series.filter((series) => series.enabled).map((series) => series.id));
  for (const rule of mapState.valueFilters.rules) {
    if (rule.enabled && rule.seriesRef.mode === 'series') roots.add(rule.seriesRef.seriesId);
  }
  return populationSeriesInUse(mapState.series, roots).length === 0;
}

/** Whether a public map opens with a refused series, whatever series the address asks for. */
export function opensWithRefusedSeries({ lastSnapshot, groupedSeriesData }: AdvancedMapAnalyticsMapDetail): boolean {
  const mapState = lastSnapshot.config;
  const activeSeriesId = resolveViewerActiveSeriesId({
    viewSeries: selectViewSeries(mapState.series, mapState.activeGroupWorkspaceId),
    savedActiveSeriesId: mapState.activeSeriesId,
  });
  return activeSeriesId !== undefined && refusedSeriesIds(mapState.series, groupedSeriesData?.warnings).has(activeSeriesId);
}

/**
 * Everything the viewer draws, from a public map or from a map state with the entity cards' overrides. The state is
 * derived during render, so the server renders the same map as the browser's first render.
 */
export function useMapViewerData(source: MapViewerSource, options: MapViewerOptions): MapViewerModel {
  const queryClient = useQueryClient();
  const user = useOptionalUser();
  const isHydrated = useIsHydrated();
  const isPublic = source.kind === 'public';
  const publicQuery = useAdvancedMapAnalyticsPublicMapQuery(isPublic ? source.publicId : '', isPublic);
  const publicMap = isPublic ? publicQuery.data : undefined;

  const stateDefinition = source.kind === 'state' ? source.state : undefined;
  const overrides = source.kind === 'state' ? source.overrides : undefined;
  const overridesKey = dataOverridesKey(overrides);
  const stateMapState = useMemo(
    () => stateDefinition
      ? applyMapRuntimeConfig(stateDefinition, { ...(JSON.parse(overridesKey) as DataOverrides), forceMapActiveView: true })
      : undefined,
    [overridesKey, stateDefinition],
  );

  const mapState = stateMapState ?? publicMap?.lastSnapshot.config ?? EMPTY_MAP_STATE;
  const hasMapState = stateMapState !== undefined || publicMap !== undefined;
  // The card draws UATs unless told otherwise, whatever the state says.
  const mapViewType: MapViewType = source.kind === 'state' ? (overrides?.mapViewType ?? 'UAT') : mapState.mapViewType;

  const bundledRemoteBaseSeriesHash = useMemo(
    () => (publicMap ? getRemoteGroupedSeriesHash(publicMap.lastSnapshot.config.series) : undefined),
    [publicMap],
  );

  const viewSeries = useMemo(
    () => selectViewSeries(mapState.series, mapState.activeGroupWorkspaceId),
    [mapState.activeGroupWorkspaceId, mapState.series],
  );
  // The reader chooses among the active set's series and those of no set; the default stays within the set (ME-40).
  const choosableSeries = useMemo(
    () => selectChoosableSeries(mapState.series, mapState.activeGroupWorkspaceId),
    [mapState.activeGroupWorkspaceId, mapState.series],
  );
  const activeSeriesId = resolveViewerActiveSeriesId({
    viewSeries,
    choosableSeries,
    savedActiveSeriesId: mapState.activeSeriesId,
    requestedSeriesId: options.seriesId,
  });
  const activeSeries = choosableSeries.find((series) => series.id === activeSeriesId);

  // The active uploaded series' notes (text, link, Markdown) for a selected UAT, from its dataset's public payload, as
  // the editor reads them (ME-21). Only the active series' dataset, only in the browser, and only by its public id:
  // a reader of a public map never calls the owner's API (a series with no public id has no notes here).
  const notesSeries = useMemo(
    () =>
      // The schema keeps exactly one of the owner's id and the public id on a series.
      activeSeries?.type === 'uploaded-map-dataset' && activeSeries.datasetPublicId?.trim() ? [activeSeries] : NO_SERIES,
    [activeSeries],
  );
  const { payloadsBySeriesId } = useUploadedMapDatasetPayloads(notesSeries, isHydrated && notesSeries.length > 0);
  const notesBySiruta = (activeSeriesId ? payloadsBySeriesId.get(activeSeriesId) : undefined) ?? NO_NOTES;

  const seriesData = useAdvancedMapAnalyticsSeriesData({
    series: mapState.series,
    publicViewer: isPublic,
    granularity: mapViewType,
    groupWorkspaces: mapState.groupWorkspaces,
    activeGroupWorkspaceId: mapState.activeGroupWorkspaceId,
    activeSeriesId,
    // Unused by the hook; the series carry their own currency and inflation settings.
    defaultCurrency: 'RON',
    defaultInflationAdjusted: false,
    valueFilterRules: mapState.valueFilters.rules,
    bundledGroupedSeriesData: publicMap?.groupedSeriesData,
    bundledRemoteBaseSeriesHash,
    enabled: hasMapState,
  });

  const activeGroupWorkspace = useMemo(
    () => (mapViewType === 'UAT' && mapState.activeGroupWorkspaceId
      ? mapState.groupWorkspaces.find((workspace) => workspace.id === mapState.activeGroupWorkspaceId)
      : undefined),
    [mapState.activeGroupWorkspaceId, mapState.groupWorkspaces, mapViewType],
  );

  const seriesById = useMemo(() => new Map(mapState.series.map((series) => [series.id, series])), [mapState.series]);

  const hasValueFilters = mapState.valueFilters.rules.some((rule) => rule.enabled);
  const groupAggregates = useMemo(() => {
    if (!activeGroupWorkspace) return NO_GROUP_AGGREGATES;
    const inputs = {
      workspace: activeGroupWorkspace,
      activeSeries,
      domainsBySeriesId: seriesData.domainsBySeriesId,
      unfilteredValuesBySeriesId: seriesData.unfilteredValuesBySeriesId,
      unitsBySeriesId: seriesData.unitsBySeriesId,
      groupValuesBySeriesId: seriesData.groupValuesBySeriesId,
    };
    const aggregates = buildGroupAggregates({ ...inputs, seriesById });
    return hasValueFilters
      ? hideFilteredGroups({
          ...inputs,
          aggregates,
          valuesBySeriesId: seriesData.valuesBySeriesId,
          mapValuesBySeriesId: seriesData.mapValuesBySeriesId,
        })
      : aggregates;
  }, [
    activeGroupWorkspace,
    activeSeries,
    hasValueFilters,
    seriesById,
    seriesData.domainsBySeriesId,
    seriesData.groupValuesBySeriesId,
    seriesData.mapValuesBySeriesId,
    seriesData.unfilteredValuesBySeriesId,
    seriesData.unitsBySeriesId,
    seriesData.valuesBySeriesId,
  ]);

  const tableData = useMemo<MapViewerTableData>(
    () => ({
      valuesBySeriesId: seriesData.valuesBySeriesId,
      unfilteredValuesBySeriesId: seriesData.unfilteredValuesBySeriesId,
      domainsBySeriesId: seriesData.domainsBySeriesId,
      groupValuesBySeriesId: seriesData.groupValuesBySeriesId,
      unitsBySeriesId: seriesData.unitsBySeriesId,
    }),
    [seriesData.domainsBySeriesId, seriesData.groupValuesBySeriesId, seriesData.unfilteredValuesBySeriesId, seriesData.unitsBySeriesId, seriesData.valuesBySeriesId],
  );

  const valuesBySiruta = seriesData.activeValues ?? EMPTY_VECTOR;
  const unfilteredValuesBySiruta = (activeSeriesId ? seriesData.unfilteredValuesBySeriesId.get(activeSeriesId) : undefined) ?? EMPTY_VECTOR;
  // `buildActiveMapRenderUnitContext`'s test for a group series.
  const activeSeriesDomain = activeSeriesId ? seriesData.domainsBySeriesId.get(activeSeriesId)?.type : undefined;

  // A group set with groups colours groups, so the classes are those of the group totals; one without groups colours
  // UATs, as in the editor.
  const coloursGroups = (colouringGroupWorkspace(activeGroupWorkspace, activeSeries)?.groups.length ?? 0) > 0;
  const binsValues = useMemo(
    () => (coloursGroups
      ? new Map([...groupAggregates].map(([groupId, aggregate]) => [groupId, aggregate.filtered ? undefined : aggregate.value]))
      : valuesBySiruta),
    [coloursGroups, groupAggregates, valuesBySiruta],
  );

  const { activeBinsPreset, binsClassification, binsCanApply, activeNoDataConfig } = useAdvancedMapAnalyticsBins({
    mapState,
    updateState: READ_ONLY,
    activeSeries,
    activeSeriesId,
    activeValues: binsValues,
    seriesWarnings: seriesData.warnings,
  });
  const bins = useMemo(
    () => ({ activeBinsPreset, binsClassification, binsCanApply, activeNoDataConfig }),
    [activeBinsPreset, activeNoDataConfig, binsCanApply, binsClassification],
  );

  const series = useMemo<MapViewerSeries[]>(
    () => choosableSeries.map((entry) => ({
      id: entry.id,
      label: resolveSeriesDisplayLabel(entry),
      unit: resolveSeriesDisplayUnit(entry, seriesData.unitsBySeriesId),
      definition: entry,
    })),
    [choosableSeries, seriesData.unitsBySeriesId],
  );

  let status: MapViewerModel['status'];
  // A confirmed 404 wins over the map the cache still holds: the map was unpublished since it was read. It stays so
  // through later failures of another kind, until a read succeeds (`isPublicMapGone`).
  if (isPublic && isPublicMapGone(publicQuery.error)) {
    status = 'unavailable';
  } else if (isPublic && !publicMap) {
    status = publicQuery.error ? 'error' : 'loading';
  } else if (seriesData.error) {
    status = 'error';
  } else if (!isHydrated) {
    // The server keeps the browser-only queries off, so their loading flags say nothing there: decide from the cache,
    // the same on the server and on the hydration render.
    status = hasCachedValues({
      queryClient,
      mapState,
      granularity: mapViewType,
      authScope: user?.id ?? 'anonymous',
      publicViewer: isPublic,
      activeSeriesId,
      bundle: publicMap?.groupedSeriesData,
      bundledRemoteBaseSeriesHash,
    }) ? 'ready' : 'loading';
  } else {
    status = seriesData.isLoading ? 'loading' : 'ready';
  }

  // A public map's title first: a rename in the hub changes the title, not the saved version's name. The server's
  // „Untitled map” is no title.
  const publicTitle = publicMap && !isUntitledMap(publicMap.title) ? publicMap.title.trim() : '';
  const title = publicTitle || mapState.mapName?.trim() || '';
  const description = source.kind === 'state' ? (source.description ?? '') : (publicMap?.description ?? '');

  return useMemo<MapViewerModel>(
    () => ({
      title,
      description,
      series,
      activeSeriesId,
      activeSeriesDomain,
      activeGroupWorkspace,
      valuesBySiruta,
      unfilteredValuesBySiruta,
      groupAggregates,
      tableData,
      bins,
      notesBySiruta,
      warnings: seriesData.warnings,
      refusedSeriesIds: seriesData.refusedSeriesIds,
      status,
      mapState,
      mapViewType,
    }),
    [
      activeGroupWorkspace,
      activeSeriesDomain,
      activeSeriesId,
      bins,
      description,
      groupAggregates,
      mapState,
      mapViewType,
      notesBySiruta,
      series,
      seriesData.refusedSeriesIds,
      seriesData.warnings,
      status,
      tableData,
      title,
      unfilteredValuesBySiruta,
      valuesBySiruta,
    ],
  );
}
