import {
  aggregateGroupMembers,
  seriesGroupAggregation,
  type GroupAggregate,
  type GroupAggregation,
} from '@/lib/map-series/group-aggregate';
import {
  applyServerGroupValue,
  type FinancialMapGroupValuesBySeriesId,
  type ServerGroupAggregate,
} from '@/lib/map-series/financial-groups';
import { resolveSeriesDisplayValueForSiruta } from '@/lib/map-series/grouping';
import type { ActiveMapRenderUnit } from '@/components/maps/polygonLabels';
import type {
  MapGroupWorkspace,
  MapSupportedSeries,
} from '@/schemas/advanced-map-analytics';
import type {
  MapSeriesDomain,
  MapSeriesDomainCache,
  MapSeriesVector,
  MapSeriesVectorCache,
} from '@/lib/map-series/interfaces';

export interface MapAnalyticsRenderUnit extends ActiveMapRenderUnit {
  /** Why the server has no per-inhabitant value for the group. */
  unavailableReason?: ServerGroupAggregate['unavailableReason'];
}

export interface ActiveMapRenderUnitContext {
  renderUnitIdBySirutaCode: Map<string, string>;
  renderUnitsById: Map<string, MapAnalyticsRenderUnit>;
  valueBySirutaCode: Map<string, string | undefined>;
}

function resolveWorkspaceGroups(params: {
  groupWorkspaces: readonly MapGroupWorkspace[];
  groupWorkspaceId: string | undefined;
  activeManualGroupId?: string;
}): readonly MapGroupWorkspace['groups'][number][] | undefined {
  if (!params.groupWorkspaceId) {
    return undefined;
  }

  const workspace = params.groupWorkspaces.find((entry) => entry.id === params.groupWorkspaceId);
  if (!workspace) {
    return undefined;
  }

  const groups = params.activeManualGroupId
    ? workspace.groups.filter((group) => group.id === params.activeManualGroupId)
    : workspace.groups;

  return groups.length > 0 ? groups : undefined;
}

function sumGroupMemberValues(
  group: MapGroupWorkspace['groups'][number],
  sourceVector: MapSeriesVector | undefined,
  aggregation: GroupAggregation
): GroupAggregate {
  return aggregateGroupMembers({ memberCodes: group.memberSirutaCodes, values: sourceVector, aggregation });
}

interface ResolvedGroupValue {
  value: string | undefined;
  membersWithValue?: number;
  memberCount?: number;
  unavailableReason?: ServerGroupAggregate['unavailableReason'];
}

function resolveGroupValue(params: {
  seriesId: string;
  series: MapSupportedSeries | undefined;
  resolvedUnit?: string;
  seriesDomain: MapSeriesDomain | undefined;
  groupWorkspaceId: string;
  group: MapGroupWorkspace['groups'][number];
  valuesBySeriesId: MapSeriesVectorCache;
  mapValuesBySeriesId: MapSeriesVectorCache;
  unfilteredValuesBySeriesId?: MapSeriesVectorCache;
  groupValuesBySeriesId?: FinancialMapGroupValuesBySeriesId;
}): ResolvedGroupValue {
  if (params.seriesDomain?.type === 'group') {
    if (params.seriesDomain.groupWorkspaceId !== params.groupWorkspaceId) {
      return { value: undefined };
    }
    const value = params.valuesBySeriesId.get(params.seriesId)?.get(params.group.id);
    if (params.series?.type !== 'map-grouped-value-series') {
      return { value };
    }
    // The group value is computed from the unfiltered source, so the counts are too. A source
    // that is not loaded gives no counts rather than zero.
    const sourceSeriesId = params.series.sourceSeriesId;
    const sourceVector =
      params.unfilteredValuesBySeriesId?.get(sourceSeriesId) ??
      params.valuesBySeriesId.get(sourceSeriesId) ??
      params.mapValuesBySeriesId.get(sourceSeriesId);
    if (!sourceVector) {
      return { value };
    }
    const { membersWithValue, memberCount } = sumGroupMemberValues(params.group, sourceVector, 'sum');
    return { value, membersWithValue, memberCount };
  }

  const sourceVector =
    params.valuesBySeriesId.get(params.seriesId) ??
    params.mapValuesBySeriesId.get(params.seriesId);
  const aggregation = seriesGroupAggregation(params.series, params.resolvedUnit);
  const aggregate = sumGroupMemberValues(params.group, sourceVector, aggregation);
  const resolved: ServerGroupAggregate = aggregation === 'server'
    ? applyServerGroupValue({
        aggregate,
        groupValuesBySeriesId: params.groupValuesBySeriesId,
        seriesId: params.seriesId,
        groupWorkspaceId: params.groupWorkspaceId,
        groupId: params.group.id,
      })
    : aggregate;
  const { value, membersWithValue, memberCount, unavailableReason } = resolved;
  return { value, membersWithValue, memberCount, ...(unavailableReason ? { unavailableReason } : {}) };
}

export function buildActiveMapRenderUnitContext(params: {
  activeSeriesId?: string;
  activeSeries?: MapSupportedSeries;
  activeSeriesUnit?: string;
  activeGroupWorkspaceId?: string;
  activeManualGroupId?: string;
  groupWorkspaces: readonly MapGroupWorkspace[];
  valuesBySeriesId: MapSeriesVectorCache;
  mapValuesBySeriesId: MapSeriesVectorCache;
  /** Every series' values before value filters; member counts of grouped series are read here. */
  unfilteredValuesBySeriesId?: MapSeriesVectorCache;
  domainsBySeriesId: MapSeriesDomainCache;
  /** Server values of per-inhabitant groups, by series id, then by group id. */
  groupValuesBySeriesId?: FinancialMapGroupValuesBySeriesId;
}): ActiveMapRenderUnitContext | undefined {
  if (!params.activeSeries || !params.activeSeriesId) {
    return undefined;
  }

  const activeSeriesDomain = params.domainsBySeriesId.get(params.activeSeriesId);
  const groupWorkspaceId = activeSeriesDomain?.type === 'group'
    ? activeSeriesDomain.groupWorkspaceId
    : params.activeGroupWorkspaceId;
  const groups = resolveWorkspaceGroups({
    groupWorkspaces: params.groupWorkspaces,
    groupWorkspaceId,
    activeManualGroupId: params.activeManualGroupId,
  });

  if (!groupWorkspaceId || !groups) {
    return undefined;
  }

  const renderUnitIdBySirutaCode = new Map<string, string>();
  const renderUnitsById = new Map<string, MapAnalyticsRenderUnit>();
  const valueBySirutaCode = new Map<string, string | undefined>();

  for (const group of groups) {
    const { value: groupValue, membersWithValue, memberCount, unavailableReason } = resolveGroupValue({
      seriesId: params.activeSeriesId,
      series: params.activeSeries,
      resolvedUnit: params.activeSeriesUnit,
      seriesDomain: activeSeriesDomain,
      groupWorkspaceId,
      group,
      valuesBySeriesId: params.valuesBySeriesId,
      mapValuesBySeriesId: params.mapValuesBySeriesId,
      unfilteredValuesBySeriesId: params.unfilteredValuesBySeriesId,
      groupValuesBySeriesId: params.groupValuesBySeriesId,
    });

    renderUnitsById.set(group.id, {
      id: group.id,
      label: group.label?.trim() || group.id,
      memberSirutaCodes: group.memberSirutaCodes,
      value: groupValue,
      unit: params.activeSeriesUnit,
      membersWithValue,
      memberCount,
      ...(unavailableReason ? { unavailableReason } : {}),
    });

    for (const sirutaCode of group.memberSirutaCodes) {
      renderUnitIdBySirutaCode.set(sirutaCode, group.id);
      valueBySirutaCode.set(sirutaCode, groupValue);
    }
  }

  return {
    renderUnitIdBySirutaCode,
    renderUnitsById,
    valueBySirutaCode,
  };
}

export function buildManualGroupDisplayValuesBySeriesId(params: {
  activeGroupWorkspaceId?: string;
  activeManualGroupId?: string;
  groupWorkspaces: readonly MapGroupWorkspace[];
  enabledSeries: readonly MapSupportedSeries[];
  valuesBySeriesId: MapSeriesVectorCache;
  mapValuesBySeriesId: MapSeriesVectorCache;
  domainsBySeriesId: MapSeriesDomainCache;
  unitsBySeriesId?: ReadonlyMap<string, string | undefined>;
  groupValuesBySeriesId?: FinancialMapGroupValuesBySeriesId;
}): MapSeriesVectorCache | undefined {
  const groups = resolveWorkspaceGroups({
    groupWorkspaces: params.groupWorkspaces,
    groupWorkspaceId: params.activeGroupWorkspaceId,
    activeManualGroupId: params.activeManualGroupId,
  });

  if (!params.activeGroupWorkspaceId || !groups) {
    return undefined;
  }

  const scopedValuesBySeriesId: MapSeriesVectorCache = new Map();

  for (const series of params.enabledSeries) {
    const seriesDomain = params.domainsBySeriesId.get(series.id);
    const displayVector = new Map<string, string | undefined>();

    for (const group of groups) {
      const { value: groupValue } = resolveGroupValue({
        seriesId: series.id,
        series,
        resolvedUnit: params.unitsBySeriesId?.get(series.id),
        seriesDomain,
        groupWorkspaceId: params.activeGroupWorkspaceId,
        group,
        valuesBySeriesId: params.valuesBySeriesId,
        mapValuesBySeriesId: params.mapValuesBySeriesId,
        groupValuesBySeriesId: params.groupValuesBySeriesId,
      });

      for (const sirutaCode of group.memberSirutaCodes) {
        displayVector.set(sirutaCode, groupValue);
      }
    }

    scopedValuesBySeriesId.set(series.id, displayVector);
  }

  return scopedValuesBySeriesId;
}

/** The value a place shows: its group's, a missing one included, where the shown groups cover it; else its own. */
export function resolveShownValue({
  displayValuesBySeriesId,
  ...own
}: Parameters<typeof resolveSeriesDisplayValueForSiruta>[0] & { displayValuesBySeriesId: MapSeriesVectorCache | undefined }): string | undefined {
  const groupValues = displayValuesBySeriesId?.get(own.seriesId);
  return groupValues?.has(own.sirutaCode) ? groupValues.get(own.sirutaCode) : resolveSeriesDisplayValueForSiruta(own);
}
