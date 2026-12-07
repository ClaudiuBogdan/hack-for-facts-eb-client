import type { MapSupportedSeries, MapGroupWorkspace } from '@/schemas/advanced-map-analytics';
import type { GroupAggregate } from './group-aggregate';
import type { FinancialMapGroupRequest, FinancialMapGroupValue } from './interfaces';

/** The server rejects a request with more groups than this. */
const MAX_FINANCIAL_MAP_GROUPS = 256;

export type FinancialMapGroupValuesBySeriesId = ReadonlyMap<string, ReadonlyMap<string, FinancialMapGroupValue>>;

export type ServerGroupAggregate = GroupAggregate & {
  readonly unavailableReason?: FinancialMapGroupValue['unavailableReason'];
};

export function isFinancialPerCapita(series: MapSupportedSeries | undefined): boolean {
  return (series?.type === 'line-items-aggregated-yearly' || series?.type === 'commitments-analytics')
    && (series.filter.normalization === 'per_capita' || series.filter.normalization === 'per_capita_euro');
}

function groupRequestKey(request: FinancialMapGroupRequest): string {
  return JSON.stringify([request.groupWorkspaceId, request.groupId, request.sourceSeriesId]);
}

/** Code-unit order, the same in every locale; the server orders its bundled requests the same way. */
function compareCodeUnits(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

/** The server rejects a blank workspace or group id, so neither is requested. */
function workspaceRequests(workspace: MapGroupWorkspace | undefined, sourceSeriesId: string): FinancialMapGroupRequest[] {
  if (!workspace || workspace.id.trim() === '') return [];
  return workspace.groups
    .filter(group => group.memberSirutaCodes.length > 0 && group.id.trim() !== '')
    .map(group => ({ groupWorkspaceId: workspace.id, groupId: group.id, sourceSeriesId, memberTerritoryCodes: [...group.memberSirutaCodes].sort() }));
}

/**
 * Non-additive direct financial groups need server normalization: those of grouped-value series, and the active
 * group set of every enabled per-inhabitant series. The active set is added one whole series at a time while the
 * request stays within the server's group limit; a series left out keeps its groups without a value.
 */
export function buildFinancialMapGroups(series: MapSupportedSeries[], workspaces: MapGroupWorkspace[] = [], activeGroupWorkspaceId?: string): FinancialMapGroupRequest[] {
  const sources = new Map(series.map(item => [item.id, item]));
  const groups = new Map<string, FinancialMapGroupRequest>();
  for (const item of series) {
    if (item.type !== 'map-grouped-value-series' || item.aggregation !== 'sum' || !isFinancialPerCapita(sources.get(item.sourceSeriesId))) continue;
    const workspace = workspaces.find(value => value.id === item.groupWorkspaceId);
    for (const request of workspaceRequests(workspace, item.sourceSeriesId)) groups.set(groupRequestKey(request), request);
  }
  const activeWorkspace = workspaces.find(value => value.id === activeGroupWorkspaceId);
  // The server names a source only by a canonical id (not blank, equal to its trim); others get no active set.
  const activeSources = series
    .filter(item => item.enabled && isFinancialPerCapita(item) && item.id !== '' && item.id === item.id.trim())
    .sort((a, b) => compareCodeUnits(a.id, b.id));
  for (const source of activeSources) {
    const added = workspaceRequests(activeWorkspace, source.id).filter(request => !groups.has(groupRequestKey(request)));
    if (groups.size + added.length > MAX_FINANCIAL_MAP_GROUPS) continue;
    for (const request of added) groups.set(groupRequestKey(request), request);
  }
  return [...groups.values()].sort((a, b) => compareCodeUnits(JSON.stringify(a), JSON.stringify(b)));
}

/** Identifies a group request or value by its group, source and exact membership. */
export function financialMapGroupKey(value: FinancialMapGroupRequest | FinancialMapGroupValue): string {
  return JSON.stringify([value.groupWorkspaceId, value.groupId, value.sourceSeriesId, [...value.memberTerritoryCodes].sort()]);
}

/** A snapshot is usable only for its exact group membership as well as its base filters. */
export function matchesFinancialMapGroups(requests: FinancialMapGroupRequest[], values: FinancialMapGroupValue[] = []): boolean {
  const keys = new Set(values.map(financialMapGroupKey));
  return values.length === requests.length && keys.size === requests.length && requests.every(request => keys.has(financialMapGroupKey(request)));
}

/**
 * A per-inhabitant group takes its value from the server (recomputed from the group's total and population); the
 * member counts stay those of the shown member values, and a group none of whose shown members has a value shows none.
 */
export function applyServerGroupValue(params: {
  aggregate: GroupAggregate;
  groupValuesBySeriesId: FinancialMapGroupValuesBySeriesId | undefined;
  seriesId: string;
  groupWorkspaceId: string;
  groupId: string;
}): ServerGroupAggregate {
  const serverValue = params.groupValuesBySeriesId?.get(params.seriesId)?.get(params.groupId);
  if (!serverValue || serverValue.groupWorkspaceId !== params.groupWorkspaceId) {
    return params.aggregate;
  }
  const { aggregate } = params;
  if (serverValue.value === null) {
    return {
      ...aggregate,
      value: undefined,
      status: 'empty',
      ...(serverValue.unavailableReason ? { unavailableReason: serverValue.unavailableReason } : {}),
    };
  }
  if (aggregate.membersWithValue === 0) {
    return { ...aggregate, value: undefined, status: 'empty' };
  }
  return {
    ...aggregate,
    value: serverValue.value,
    status: aggregate.membersWithValue === aggregate.memberCount ? 'complete' : 'partial',
  };
}
