import {
  aggregateGroupMembers,
  seriesGroupAggregation,
  type GroupAggregate,
  type GroupAggregation,
} from '@/lib/map-series/group-aggregate';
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

export interface ActiveMapRenderUnitContext {
  renderUnitIdBySirutaCode: Map<string, string>;
  renderUnitsById: Map<string, ActiveMapRenderUnit>;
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
  const { value, membersWithValue, memberCount } = sumGroupMemberValues(
    params.group,
    sourceVector,
    seriesGroupAggregation(params.series, params.resolvedUnit)
  );
  return { value, membersWithValue, memberCount };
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
  const renderUnitsById = new Map<string, ActiveMapRenderUnit>();
  const valueBySirutaCode = new Map<string, string | undefined>();

  for (const group of groups) {
    const { value: groupValue, membersWithValue, memberCount } = resolveGroupValue({
      seriesId: params.activeSeriesId,
      series: params.activeSeries,
      resolvedUnit: params.activeSeriesUnit,
      seriesDomain: activeSeriesDomain,
      groupWorkspaceId,
      group,
      valuesBySeriesId: params.valuesBySeriesId,
      mapValuesBySeriesId: params.mapValuesBySeriesId,
      unfilteredValuesBySeriesId: params.unfilteredValuesBySeriesId,
    });

    renderUnitsById.set(group.id, {
      id: group.id,
      label: group.label?.trim() || group.id,
      memberSirutaCodes: group.memberSirutaCodes,
      value: groupValue,
      unit: params.activeSeriesUnit,
      membersWithValue,
      memberCount,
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
      });

      for (const sirutaCode of group.memberSirutaCodes) {
        displayVector.set(sirutaCode, groupValue);
      }
    }

    scopedValuesBySeriesId.set(series.id, displayVector);
  }

  return scopedValuesBySeriesId;
}
