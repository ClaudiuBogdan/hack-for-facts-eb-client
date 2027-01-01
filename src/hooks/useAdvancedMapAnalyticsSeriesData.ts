import { useMemo } from 'react';
import { queryOptions, useQuery } from '@tanstack/react-query';
import type { Currency } from '@/schemas/charts';
import type {
  AdvancedMapAnalyticsValueFilterRule,
  MapGroupWorkspace,
  MapSupportedSeries,
} from '@/schemas/advanced-map-analytics';
import { MapSeriesRequestError, fetchGroupedSeriesData } from '@/lib/api/map-series';
import { calculateMapSeriesValues } from '@/lib/map-series/calculation';
import { parseGroupedSeriesWideCsv } from '@/lib/map-series/csv';
import {
  buildRemoteGroupedSeriesState,
  resolveSeriesUnitOverride,
  serializeRemoteFetchSeriesForRequest,
} from '@/lib/map-series/grouped-series-request';
import { applyAdvancedMapAnalyticsValueFilters } from '@/lib/map-series/value-filters';
import { seriesGroupAggregation } from '@/lib/map-series/group-aggregate';
import { projectGroupedValuesToSiruta } from '@/lib/map-series/grouping';
import { refusedSeriesIds } from '@/lib/map-series/refused-series';
import { GroupedSeriesDataResponseSchema } from '@/lib/map-series/interfaces';
import type {
  FinancialMapGroupValue,
  GroupedSeriesDataRequest,
  GroupedSeriesDataResponse,
  MapSeriesDomainCache,
  MapSeriesVectorCache,
  MapSeriesWarning,
} from '@/lib/map-series/interfaces';
import { buildFinancialMapGroups, financialMapGroupKey, matchesFinancialMapGroups } from '@/lib/map-series/financial-groups';
import { useOptionalUser } from '@/lib/auth';
import { useMapPopulationSeries } from './useMapPopulationSeries';

const isBrowser = typeof window !== 'undefined';

/** How long a public map's reader waits for its figures before the page says they could not be loaded (each of two tries). */
const PUBLIC_FIGURES_LIMIT_MS = 30_000;

interface UseAdvancedMapAnalyticsSeriesDataParams {
  publicViewer?: boolean;
  granularity?: 'UAT' | 'County';
  series: MapSupportedSeries[];
  groupWorkspaces?: MapGroupWorkspace[];
  activeGroupWorkspaceId?: string;
  activeSeriesId?: string;
  defaultCurrency: Currency;
  defaultInflationAdjusted: boolean;
  enabled?: boolean;
  valueFilterRules?: AdvancedMapAnalyticsValueFilterRule[];
  localValuesBySeriesId?: MapSeriesVectorCache;
  localUnitsBySeriesId?: Map<string, string | undefined>;
  bundledGroupedSeriesData?: GroupedSeriesDataResponse;
  bundledRemoteBaseSeriesHash?: string;
}

interface AdvancedMapAnalyticsSeriesDataResult {
  valuesBySeriesId: MapSeriesVectorCache;
  unfilteredValuesBySeriesId: MapSeriesVectorCache;
  mapValuesBySeriesId: MapSeriesVectorCache;
  unitsBySeriesId: Map<string, string | undefined>;
  domainsBySeriesId: MapSeriesDomainCache;
  /** Server values of the active group set's groups, by series id, then by group id. */
  groupValuesBySeriesId: Map<string, Map<string, FinancialMapGroupValue>>;
  warnings: MapSeriesWarning[];
  /** The series without values because the API refuses their selection, or that of a series they are made from. */
  refusedSeriesIds: ReadonlySet<string>;
  matchedSirutaCodes?: Set<string>;
  activeSeriesId?: string;
  activeValues?: Map<string, string | undefined>;
  activeCanonicalValues?: Map<string, string | undefined>;
  isLoading: boolean;
  isFetching: boolean;
  error: Error | null;
}

export function useAdvancedMapAnalyticsSeriesData(
  params: UseAdvancedMapAnalyticsSeriesDataParams
): AdvancedMapAnalyticsSeriesDataResult {
  const user = useOptionalUser();
  const normalizedSeries = useMemo(
    () => params.series.map((series) => normalizeSeriesDefaults(series)),
    [params.series]
  );

  const normalizedEnabledSeries = useMemo(
    () => normalizedSeries.filter((series) => series.enabled),
    [normalizedSeries]
  );

  const resolvedActiveSeriesId = useMemo(() => {
    if (!params.activeSeriesId) {
      return undefined;
    }

    return normalizedEnabledSeries.some((series) => series.id === params.activeSeriesId)
      ? params.activeSeriesId
      : undefined;
  }, [normalizedEnabledSeries, params.activeSeriesId]);

  const relevantWarningSeriesIds = useMemo(() => {
    const scopedSeriesIds = new Set(normalizedEnabledSeries.map((series) => series.id));

    for (const rule of params.valueFilterRules ?? []) {
      if (!rule.enabled) {
        continue;
      }

      if (rule.seriesRef.mode === 'series') {
        scopedSeriesIds.add(rule.seriesRef.seriesId);
        continue;
      }

      if (resolvedActiveSeriesId) {
        scopedSeriesIds.add(resolvedActiveSeriesId);
      }
    }

    return scopedSeriesIds;
  }, [normalizedEnabledSeries, params.valueFilterRules, resolvedActiveSeriesId]);

  const remoteGroupedSeriesState = useMemo(
    () => buildRemoteGroupedSeriesState(normalizedSeries),
    [normalizedSeries]
  );
  const normalizedBaseSeries = remoteGroupedSeriesState.baseSeries;
  const financialGroups = useMemo(
    () => buildFinancialMapGroupRequests({
      series: normalizedSeries,
      groupWorkspaces: params.groupWorkspaces,
      activeGroupWorkspaceId: params.activeGroupWorkspaceId,
      granularity: params.granularity ?? 'UAT',
    }),
    [normalizedSeries, params.groupWorkspaces, params.activeGroupWorkspaceId, params.granularity]
  );
  // Snapshots are immutable inputs, not seeds for the shared live-query cache.
  const bundle = useMemo(() => {
    const parsed = GroupedSeriesDataResponseSchema.safeParse(params.bundledGroupedSeriesData);
    return parsed.success ? parsed.data : undefined;
  }, [params.bundledGroupedSeriesData]);
  const compatibleBundle = bundle !== undefined &&
    matchesFinancialMapGroups(financialGroups, bundle.groupValues) &&
    params.bundledRemoteBaseSeriesHash === remoteGroupedSeriesState.remoteBaseSeriesHash &&
    bundle.manifest.granularity === (params.granularity ?? 'UAT') &&
    !remoteGroupedSeriesState.remoteBaseSeries.some(series => series.type === 'uploaded-map-dataset')
      ? bundle : undefined;

  const seriesDataQueryOptions = advancedMapAnalyticsSeriesDataQueryOptions({
    series: normalizedSeries,
    granularity: params.granularity ?? 'UAT',
    publicViewer: params.publicViewer,
    authScope: user?.id ?? 'anonymous',
    groupWorkspaces: params.groupWorkspaces,
    activeGroupWorkspaceId: params.activeGroupWorkspaceId,
  });
  const groupedDataQuery = useQuery<GroupedSeriesDataResponse, Error>({
    ...seriesDataQueryOptions,
    enabled: compatibleBundle === undefined && isBrowser && (params.enabled ?? true),
    // While only the group set changes, the previous values stay on screen; group values that no longer match a
    // request are dropped below.
    placeholderData: (previousData, previousQuery) =>
      previousQuery && hasSameBaseRequest(previousQuery.queryKey, seriesDataQueryOptions.queryKey) ? previousData : undefined,
  });

  // Offline, a map's read is paused, not loading: it has no figures yet, which is not „no data".
  const waitsForNetwork = groupedDataQuery.isPaused && groupedDataQuery.isPending && remoteGroupedSeriesState.remoteBaseSeries.length > 0;

  const population = useMapPopulationSeries(normalizedSeries, params.granularity ?? 'UAT', params.enabled ?? true, relevantWarningSeriesIds);

  const calculated = useMemo(() => {
    const groupedResponse = compatibleBundle ?? groupedDataQuery.data;
    const requestedGroupKeys = new Set(financialGroups.map(financialMapGroupKey));
    const groupValues = groupedResponse?.groupValues?.filter(value => requestedGroupKeys.has(financialMapGroupKey(value)));
    const baseVectors: MapSeriesVectorCache = new Map();
    const baseUnits = new Map<string, string | undefined>();
    const warnings: MapSeriesWarning[] = [];

    for (const baseSeries of normalizedBaseSeries) {
      baseVectors.set(baseSeries.id, new Map());
      baseUnits.set(baseSeries.id, resolveSeriesUnitOverride(baseSeries));
    }

    if (groupedResponse) {
      for (const manifestSeries of groupedResponse.manifest.series) {
        if (!baseVectors.has(manifestSeries.series_id)) {
          baseVectors.set(manifestSeries.series_id, new Map());
        }

        const manifestUnit = normalizeUnit(manifestSeries.unit);
        if (manifestUnit !== undefined || !baseUnits.has(manifestSeries.series_id)) {
          baseUnits.set(manifestSeries.series_id, manifestUnit);
        }
      }

      const manifestSeriesIds = groupedResponse.manifest.series.map((entry) => entry.series_id);
      const parsedPayload = parseGroupedSeriesWideCsv(
        groupedResponse.payload.data,
        manifestSeriesIds
      );
      for (const [seriesId, vector] of parsedPayload.valuesBySeriesId.entries()) {
        if (!baseVectors.has(seriesId)) {
          baseVectors.set(seriesId, new Map());
        }

        const targetVector = baseVectors.get(seriesId);
        if (targetVector === undefined) {
          continue;
        }

        for (const [sirutaCode, value] of vector.entries()) {
          targetVector.set(sirutaCode, value);
        }
      }

      if (parsedPayload.warnings.length > 0) {
        warnings.push(...parsedPayload.warnings);
      }

      if (groupedResponse.warnings?.length) {
        warnings.push(...groupedResponse.warnings);
      }
    }

    if (params.localValuesBySeriesId?.size) {
      for (const [seriesId, localVector] of params.localValuesBySeriesId.entries()) {
        if (!baseVectors.has(seriesId)) {
          baseVectors.set(seriesId, new Map());
        }

        const targetVector = baseVectors.get(seriesId);
        if (targetVector === undefined) {
          continue;
        }

        targetVector.clear();
        for (const [sirutaCode, value] of localVector.entries()) {
          targetVector.set(sirutaCode, value);
        }
      }
    }

    if (params.localUnitsBySeriesId?.size) {
      for (const [seriesId, localUnit] of params.localUnitsBySeriesId.entries()) {
        const normalizedLocalUnit = normalizeUnit(localUnit);
        if (normalizedLocalUnit !== undefined || !baseUnits.has(seriesId)) {
          baseUnits.set(seriesId, normalizedLocalUnit);
        }
      }
    }

    for (const [id, vector] of population.values) {
      // Caller-provided datasets retain their explicit override; annual sources are always live.
      const entry = normalizedSeries.find(series => series.id === id);
      if (!params.localValuesBySeriesId?.has(id) || (entry?.type === 'geojson-dataset-series' && entry.datasetKey === 'annualPopulation')) {
        baseVectors.set(id, vector);
        baseUnits.set(id, population.units.get(id));
      }
    }
    warnings.push(...population.warnings);

    const calculationResult = calculateMapSeriesValues({
      series: normalizedSeries,
      groupWorkspaces: params.groupWorkspaces,
      baseValuesBySeriesId: baseVectors,
      financialGroupValues: groupValues,
      unitsBySeriesId: baseUnits,
    });

    const displayValuesBySeriesId: MapSeriesVectorCache = new Map();
    for (const series of normalizedEnabledSeries) {
      displayValuesBySeriesId.set(
        series.id,
        new Map(calculationResult.valuesBySeriesId.get(series.id) ?? [])
      );
    }

    const groupValuesBySeriesId = new Map<string, Map<string, FinancialMapGroupValue>>();
    for (const groupValue of groupValues ?? []) {
      if (groupValue.groupWorkspaceId !== params.activeGroupWorkspaceId) {
        continue;
      }
      const seriesGroupValues = groupValuesBySeriesId.get(groupValue.sourceSeriesId) ?? new Map<string, FinancialMapGroupValue>();
      seriesGroupValues.set(groupValue.groupId, groupValue);
      groupValuesBySeriesId.set(groupValue.sourceSeriesId, seriesGroupValues);
    }

    const refused = refusedSeriesIds(normalizedSeries, warnings);
    const valueFilterResult = applyAdvancedMapAnalyticsValueFilters({
      // A filter on a refused series has nothing to compare: it is left out, and says so, instead of leaving out every place.
      allValuesBySeriesId: refused.size === 0
        ? calculationResult.valuesBySeriesId
        : new Map([...calculationResult.valuesBySeriesId].filter(([id]) => !refused.has(id))),
      displayValuesBySeriesId,
      domainsBySeriesId: calculationResult.domainsBySeriesId,
      groupWorkspaces: params.groupWorkspaces,
      activeGroupWorkspaceId: params.activeGroupWorkspaceId,
      groupAggregationBySeriesId: new Map(normalizedSeries.map(series => [
        series.id,
        seriesGroupAggregation(series, calculationResult.unitsBySeriesId.get(series.id)),
      ])),
      // A per-inhabitant group compares by the server's value, the one the map shows.
      serverGroupValuesBySeriesId: groupValuesBySeriesId,
      activeSeriesId: resolvedActiveSeriesId,
      rules: params.valueFilterRules ?? [],
    });

    // That a refused series could not be calculated is no second problem; other faults of it show once it has values.
    const scopedCalculationWarnings = calculationResult.warnings.filter((warning) =>
      isWarningRelevantToSeriesScope(warning, relevantWarningSeriesIds) && !refused.has(warning.seriesId ?? '')
    );

    warnings.push(...scopedCalculationWarnings);
    warnings.push(...valueFilterResult.warnings);

    const mapValuesBySeriesId = projectGroupedValuesToSiruta({
      valuesBySeriesId: valueFilterResult.valuesBySeriesId,
      domainsBySeriesId: calculationResult.domainsBySeriesId,
      groupWorkspaces: params.groupWorkspaces ?? [],
    });

    return {
      valuesBySeriesId: valueFilterResult.valuesBySeriesId,
      unfilteredValuesBySeriesId: calculationResult.valuesBySeriesId,
      mapValuesBySeriesId,
      unitsBySeriesId: calculationResult.unitsBySeriesId,
      domainsBySeriesId: calculationResult.domainsBySeriesId,
      groupValuesBySeriesId,
      matchedSirutaCodes: valueFilterResult.matchedSirutaCodes,
      warnings,
      refusedSeriesIds: refused,
    };
  }, [
    population.values, population.units, population.warnings,
    groupedDataQuery.data,
    compatibleBundle,
    financialGroups,
    params.localUnitsBySeriesId,
    params.localValuesBySeriesId,
    params.groupWorkspaces,
    params.activeGroupWorkspaceId,
    normalizedEnabledSeries,
    normalizedSeries,
    normalizedBaseSeries,
    params.valueFilterRules,
    relevantWarningSeriesIds,
    resolvedActiveSeriesId,
  ]);

  return {
    valuesBySeriesId: calculated.valuesBySeriesId,
    unfilteredValuesBySeriesId: calculated.unfilteredValuesBySeriesId,
    mapValuesBySeriesId: calculated.mapValuesBySeriesId,
    unitsBySeriesId: calculated.unitsBySeriesId,
    domainsBySeriesId: calculated.domainsBySeriesId,
    groupValuesBySeriesId: calculated.groupValuesBySeriesId,
    warnings: calculated.warnings,
    refusedSeriesIds: calculated.refusedSeriesIds,
    matchedSirutaCodes: calculated.matchedSirutaCodes,
    activeSeriesId: resolvedActiveSeriesId,
    activeValues: resolvedActiveSeriesId
      ? calculated.mapValuesBySeriesId.get(resolvedActiveSeriesId)
      : undefined,
    activeCanonicalValues: resolvedActiveSeriesId
      ? calculated.valuesBySeriesId.get(resolvedActiveSeriesId)
      : undefined,
    isLoading: population.isLoading || (compatibleBundle === undefined && (groupedDataQuery.isLoading || waitsForNetwork)),
    isFetching: population.isFetching || (compatibleBundle === undefined && groupedDataQuery.isFetching),
    error: population.error ?? (compatibleBundle === undefined ? groupedDataQuery.error ?? null : null),
  };
}

export function advancedMapAnalyticsSeriesDataQueryOptions(params: {
  granularity?: 'UAT' | 'County';
  publicViewer?: boolean;
  authScope?: string;
  series: MapSupportedSeries[];
  groupWorkspaces?: MapGroupWorkspace[];
  activeGroupWorkspaceId?: string;
}) {
  const normalizedSeries = params.series.map((series) =>
    normalizeSeriesDefaults(series)
  );
  const remoteGroupedSeriesState = buildRemoteGroupedSeriesState(normalizedSeries);
  const normalizedRemoteBaseSeries = remoteGroupedSeriesState.remoteBaseSeries;
  // Public reads can finish before Clerk restores a session. Changing their key then would
  // put the viewer back into loading and clear a shared selection. As in fetchGroupedSeriesData,
  // any owner dataset makes the entire request account-specific.
  const publicRead = params.publicViewer && !normalizedRemoteBaseSeries.some(
    (series) => series.type === 'uploaded-map-dataset' && series.datasetId
  );
  // Its own scope: a public read has a time limit, and never shares a request with one that has none.
  const authScope = publicRead ? 'public' : params.authScope ?? 'anonymous';
  const baseSeriesHash = remoteGroupedSeriesState.remoteBaseSeriesHash;
  const granularity = params.granularity ?? 'UAT';
  const groups = buildFinancialMapGroupRequests({
    series: normalizedSeries,
    groupWorkspaces: params.groupWorkspaces,
    activeGroupWorkspaceId: params.activeGroupWorkspaceId,
    granularity,
  });
  return queryOptions<GroupedSeriesDataResponse, Error>({
    queryKey: ['advanced-map-analytics-series-data', granularity, authScope, baseSeriesHash, JSON.stringify(groups)],
    queryFn: async () => {
      if (normalizedRemoteBaseSeries.length === 0) {
        return {
          manifest: {
            generated_at: new Date().toISOString(),
            format: 'wide_matrix_v1',
            granularity,
            series: [],
          },
          payload: {
            mime: 'text/csv',
            compression: 'none',
            data: 'siruta_code',
          },
          warnings: [],
        };
      }

      const series = normalizedRemoteBaseSeries.map((entry) => serializeRemoteFetchSeriesForRequest(entry)) as typeof normalizedRemoteBaseSeries;
      // One limit for a try, its second request (without the groups) included.
      const limit = publicRead ? { signal: AbortSignal.timeout(PUBLIC_FIGURES_LIMIT_MS) } : undefined;
      const read = (request: GroupedSeriesDataRequest) => (limit ? fetchGroupedSeriesData(request, limit) : fetchGroupedSeriesData(request));
      if (groups.length === 0) {
        return read({ granularity, series });
      }
      try {
        return await read({ granularity, groups, series });
      } catch (error) {
        if (!isRejectedGroupRequest(error)) {
          throw error;
        }
        // One stale or oversized group must not blank the whole map: read it without groups, their values missing.
        const response = await read({ granularity, series });
        return {
          ...response,
          groupValues: groups.map((group): FinancialMapGroupValue => ({
            ...group,
            value: null,
            unit: '',
            missingYears: [],
            unavailableReason: 'invalid_group_request',
          })),
        };
      }
    },
    // Native values are publication-dependent; do not retain private or stale map results.
    staleTime: 0,
    gcTime: 0,
  });
}

/**
 * The server rejects the whole request for one bad group: `InvalidInputError` from its checks, `ValidationError`
 * from its request schema's limits. Only a request that carried groups is retried.
 */
function isRejectedGroupRequest(error: unknown): boolean {
  return error instanceof MapSeriesRequestError && error.status === 400
    && (error.code === 'InvalidInputError' || error.code === 'ValidationError');
}

/** Same boundaries, account and base series: the requests differ at most in their groups. */
function hasSameBaseRequest(previousKey: readonly unknown[], currentKey: readonly unknown[]): boolean {
  return JSON.stringify(previousKey.slice(0, -1)) === JSON.stringify(currentKey.slice(0, -1));
}

/** Group members are UATs, so the active group set is requested for UAT maps only. */
function buildFinancialMapGroupRequests(params: {
  series: MapSupportedSeries[];
  groupWorkspaces?: MapGroupWorkspace[];
  activeGroupWorkspaceId?: string;
  granularity: 'UAT' | 'County';
}) {
  return buildFinancialMapGroups(
    params.series,
    params.groupWorkspaces,
    params.granularity === 'UAT' ? params.activeGroupWorkspaceId : undefined
  );
}

function normalizeSeriesDefaults(
  series: MapSupportedSeries
): MapSupportedSeries {
  if (series.type !== 'line-items-aggregated-yearly' && series.type !== 'commitments-analytics') {
    return series;
  }

  const normalizationRaw = series.filter.normalization;
  const normalization =
    normalizationRaw === 'total_euro'
      ? 'total'
      : normalizationRaw === 'per_capita_euro'
        ? 'per_capita'
        : normalizationRaw;
  const useLegacyEuroCurrency =
    normalizationRaw === 'total_euro' || normalizationRaw === 'per_capita_euro';
  const forceInflationDisabled = normalization === 'percent_gdp';

  if (!useLegacyEuroCurrency && !forceInflationDisabled) {
    return series;
  }

  return {
    ...series,
    filter: {
      ...series.filter,
      ...(normalization !== undefined ? { normalization } : {}),
      ...(useLegacyEuroCurrency ? { currency: 'EUR' as const } : {}),
      ...(forceInflationDisabled ? { inflation_adjusted: false } : {}),
    },
  } as MapSupportedSeries;
}

function normalizeUnit(unit: string | undefined): string | undefined {
  if (typeof unit !== 'string') {
    return undefined;
  }

  const trimmed = unit.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function isWarningRelevantToSeriesScope(
  warning: MapSeriesWarning,
  relevantSeriesIds: Set<string>
): boolean {
  if (warning.seriesId && relevantSeriesIds.has(warning.seriesId)) {
    return true;
  }

  if (warning.dependencySeriesId && relevantSeriesIds.has(warning.dependencySeriesId)) {
    return true;
  }

  return warning.seriesId === undefined && warning.dependencySeriesId === undefined;
}
