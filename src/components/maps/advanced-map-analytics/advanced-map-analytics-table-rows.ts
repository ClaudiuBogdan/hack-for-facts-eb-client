import {
  aggregateGroupMembers,
  seriesGroupAggregation,
} from '@/lib/map-series/group-aggregate';
import {
  applyServerGroupValue,
  type FinancialMapGroupValuesBySeriesId,
  type ServerGroupAggregate,
} from '@/lib/map-series/financial-groups';
import type {
  MapGroup,
  MapGroupWorkspace,
  MapSupportedSeries,
} from '@/schemas/advanced-map-analytics';
import type {
  MapSeriesDomainCache,
  MapSeriesVectorCache,
} from '@/lib/map-series/interfaces';
import type {
  AdvancedMapAnalyticsTableRow,
  AdvancedMapAnalyticsTableRowMode,
  AdvancedMapAnalyticsTableSeriesColumn,
} from './advanced-map-analytics-table-types';

export interface AdvancedMapAnalyticsTableUatMetadata {
  uatName: string;
  countyName: string;
  entityCui?: string;
}

/** Group totals of UAT series, by group row id, then by series id. */
export type AdvancedMapAnalyticsGroupAggregatesByRowId = ReadonlyMap<string, Readonly<Record<string, ServerGroupAggregate>>>;

export interface AdvancedMapAnalyticsTableRowsResult {
  rows: AdvancedMapAnalyticsTableRow[];
  rowMode: AdvancedMapAnalyticsTableRowMode;
  hiddenUngroupedUatCount: number;
  groupAggregatesByRowId: AdvancedMapAnalyticsGroupAggregatesByRowId;
}

const EMPTY_TABLE_ROWS: AdvancedMapAnalyticsTableRow[] = [];
const EMPTY_GROUP_AGGREGATES: AdvancedMapAnalyticsGroupAggregatesByRowId = new Map();
/** Built once: the same comparison through `localeCompare` builds its rules again for each pair of names. */
export const TABLE_ROW_NAME_COLLATOR = new Intl.Collator(undefined, {
  sensitivity: 'base',
});

export const EMPTY_ADVANCED_MAP_ANALYTICS_TABLE_ROWS_RESULT: AdvancedMapAnalyticsTableRowsResult = {
  rows: EMPTY_TABLE_ROWS,
  rowMode: 'uat_rows',
  hiddenUngroupedUatCount: 0,
  groupAggregatesByRowId: EMPTY_GROUP_AGGREGATES,
};

export function getDefaultAdvancedMapAnalyticsTableRowMode(params: {
  activeGroupWorkspace?: MapGroupWorkspace;
}): AdvancedMapAnalyticsTableRowMode {
  return params.activeGroupWorkspace && params.activeGroupWorkspace.groups.length > 0
    ? 'group_rows_with_members'
    : 'uat_rows';
}

export function resolveAdvancedMapAnalyticsTableRowMode(params: {
  preferredRowMode: AdvancedMapAnalyticsTableRowMode | null | undefined;
  activeGroupWorkspace?: MapGroupWorkspace;
}): AdvancedMapAnalyticsTableRowMode {
  const fallback = getDefaultAdvancedMapAnalyticsTableRowMode({
    activeGroupWorkspace: params.activeGroupWorkspace,
  });

  const preferred = params.preferredRowMode ?? fallback;
  if (preferred === 'uat_rows') {
    return preferred;
  }

  return params.activeGroupWorkspace && params.activeGroupWorkspace.groups.length > 0
    ? preferred
    : 'uat_rows';
}

export function buildAdvancedMapAnalyticsTableRows(params: {
  rowMode: AdvancedMapAnalyticsTableRowMode;
  activeGroupWorkspace?: MapGroupWorkspace;
  seriesColumns: AdvancedMapAnalyticsTableSeriesColumn[];
  enabledSeries: MapSupportedSeries[];
  valuesBySeriesId: MapSeriesVectorCache;
  mapValuesBySeriesId: MapSeriesVectorCache;
  domainsBySeriesId: MapSeriesDomainCache;
  groupValuesBySirutaCode: Map<string, Record<string, string | undefined>>;
  uatMetadataBySirutaCode: Map<string, AdvancedMapAnalyticsTableUatMetadata>;
  activeSeriesId?: string;
  showMemberValues: boolean;
  unknownCountyLabel: string;
  /** Server values of per-inhabitant groups, by series id, then by group id. */
  groupValuesBySeriesId?: FinancialMapGroupValuesBySeriesId;
}): AdvancedMapAnalyticsTableRowsResult {
  const effectiveRowMode = resolveAdvancedMapAnalyticsTableRowMode({
    preferredRowMode: params.rowMode,
    activeGroupWorkspace: params.activeGroupWorkspace,
  });

  if (effectiveRowMode === 'uat_rows' || !params.activeGroupWorkspace) {
    return {
      rows: buildUatRows(params),
      rowMode: 'uat_rows',
      hiddenUngroupedUatCount: 0,
      groupAggregatesByRowId: EMPTY_GROUP_AGGREGATES,
    };
  }

  const { rows, groupAggregatesByRowId } = buildGroupRows({
    ...params,
    rowMode: effectiveRowMode,
    activeGroupWorkspace: params.activeGroupWorkspace,
  });
  const rowScopeSeriesColumns = getRowScopeSeriesColumns({
    seriesColumns: params.seriesColumns,
    activeSeriesId: params.activeSeriesId,
  });

  return {
    rows,
    rowMode: effectiveRowMode,
    hiddenUngroupedUatCount: countUngroupedUats({
      activeGroupWorkspace: params.activeGroupWorkspace,
      rowScopeSeriesColumns,
      mapValuesBySeriesId: params.mapValuesBySeriesId,
      domainsBySeriesId: params.domainsBySeriesId,
    }),
    groupAggregatesByRowId,
  };
}

function buildUatRows(params: {
  seriesColumns: AdvancedMapAnalyticsTableSeriesColumn[];
  enabledSeries: MapSupportedSeries[];
  valuesBySeriesId: MapSeriesVectorCache;
  mapValuesBySeriesId: MapSeriesVectorCache;
  domainsBySeriesId: MapSeriesDomainCache;
  groupValuesBySirutaCode: Map<string, Record<string, string | undefined>>;
  uatMetadataBySirutaCode: Map<string, AdvancedMapAnalyticsTableUatMetadata>;
  activeSeriesId?: string;
  unknownCountyLabel: string;
}): AdvancedMapAnalyticsTableRow[] {
  const rowScopeSeriesColumns = getRowScopeSeriesColumns({
    seriesColumns: params.seriesColumns,
    activeSeriesId: params.activeSeriesId,
  });
  const seriesById = new Map(params.enabledSeries.map((series) => [series.id, series]));
  const uniqueSirutaCodes = new Set<string>();

  for (const seriesColumn of rowScopeSeriesColumns) {
    const vector = params.mapValuesBySeriesId.get(seriesColumn.id);
    if (!vector) {
      continue;
    }

    for (const [sirutaCode, value] of vector.entries()) {
      if (value === undefined && !hasOwnValueInGroupedSeries({ ...params, series: seriesById.get(seriesColumn.id), sirutaCode })) {
        continue;
      }
      uniqueSirutaCodes.add(String(sirutaCode));
    }
  }

  return [...uniqueSirutaCodes]
    .map((sirutaCode) => {
      const metadata = params.uatMetadataBySirutaCode.get(sirutaCode);
      const uatName = metadata?.uatName || `UAT ${sirutaCode}`;
      const countyName = metadata?.countyName || params.unknownCountyLabel;
      const rowValuesBySeriesId: Record<string, string | undefined> = {};

      for (const seriesColumn of params.seriesColumns) {
        rowValuesBySeriesId[seriesColumn.id] = resolveMemberRowSeriesValue({
          series: seriesById.get(seriesColumn.id),
          seriesId: seriesColumn.id,
          sirutaCode,
          valuesBySeriesId: params.valuesBySeriesId,
          domainsBySeriesId: params.domainsBySeriesId,
        });
      }

      return {
        rowId: getUatTableRowId(sirutaCode),
        kind: 'uat',
        depth: 0,
        sirutaCode,
        uatName,
        countyName,
        entityCui: metadata?.entityCui,
        groupValuesByGroupingId: params.groupValuesBySirutaCode.get(sirutaCode),
        valuesBySeriesId: rowValuesBySeriesId,
        searchText: buildSearchText([uatName, countyName, sirutaCode, metadata?.entityCui]),
        binFilterKey: sirutaCode,
      } satisfies AdvancedMapAnalyticsTableRow;
    })
    .sort(compareAdvancedMapAnalyticsRowsByNameAndKey);
}

function buildGroupRows(params: {
  rowMode: Exclude<AdvancedMapAnalyticsTableRowMode, 'uat_rows'>;
  activeGroupWorkspace: MapGroupWorkspace;
  seriesColumns: AdvancedMapAnalyticsTableSeriesColumn[];
  enabledSeries: MapSupportedSeries[];
  valuesBySeriesId: MapSeriesVectorCache;
  domainsBySeriesId: MapSeriesDomainCache;
  groupValuesBySirutaCode: Map<string, Record<string, string | undefined>>;
  uatMetadataBySirutaCode: Map<string, AdvancedMapAnalyticsTableUatMetadata>;
  activeSeriesId?: string;
  showMemberValues: boolean;
  unknownCountyLabel: string;
  groupValuesBySeriesId?: FinancialMapGroupValuesBySeriesId;
}): { rows: AdvancedMapAnalyticsTableRow[]; groupAggregatesByRowId: AdvancedMapAnalyticsGroupAggregatesByRowId } {
  const seriesById = new Map(params.enabledSeries.map((series) => [series.id, series]));
  const groupAggregatesByRowId = new Map<string, Record<string, ServerGroupAggregate>>();
  const rowScopeSeriesColumns = getRowScopeSeriesColumns({
    seriesColumns: params.seriesColumns,
    activeSeriesId: params.activeSeriesId,
  });
  const rows: AdvancedMapAnalyticsTableRow[] = [];
  const groupWorkspaceLabel =
    params.activeGroupWorkspace.label ||
    params.activeGroupWorkspace.key ||
    params.activeGroupWorkspace.id;

  for (const group of params.activeGroupWorkspace.groups) {
    const orderedMemberCodes = getOrderedGroupMemberCodes(group);
    const memberMetadata = orderedMemberCodes.map((sirutaCode) => ({
      sirutaCode,
      metadata: params.uatMetadataBySirutaCode.get(sirutaCode),
    }));
    const groupLabel = group.label || group.id;
    const primarySirutaCode = orderedMemberCodes[0] ?? group.primarySirutaCode;
    const primaryUatName = primarySirutaCode
      ? params.uatMetadataBySirutaCode.get(primarySirutaCode)?.uatName ?? `UAT ${primarySirutaCode}`
      : undefined;
    const groupRowId = getGroupTableRowId(params.activeGroupWorkspace.id, group.id);
    const groupValuesBySeriesId: Record<string, string | undefined> = {};
    const groupAggregatesBySeriesId: Record<string, ServerGroupAggregate> = {};

    for (const seriesColumn of params.seriesColumns) {
      const resolved = resolveGroupRowSeriesValue({
        series: seriesById.get(seriesColumn.id),
        resolvedUnit: seriesColumn.unit,
        seriesId: seriesColumn.id,
        group,
        groupWorkspaceId: params.activeGroupWorkspace.id,
        valuesBySeriesId: params.valuesBySeriesId,
        domainsBySeriesId: params.domainsBySeriesId,
        groupValuesBySeriesId: params.groupValuesBySeriesId,
      });
      groupValuesBySeriesId[seriesColumn.id] = resolved.value;
      if (resolved.aggregate) {
        groupAggregatesBySeriesId[seriesColumn.id] = resolved.aggregate;
      }
    }

    // A group whose members have values stays listed even when its total cannot be added.
    const hasScopedValue = rowScopeSeriesColumns.some(
      (seriesColumn) =>
        groupValuesBySeriesId[seriesColumn.id] !== undefined ||
        (groupAggregatesBySeriesId[seriesColumn.id]?.membersWithValue ?? 0) > 0 ||
        orderedMemberCodes.some((sirutaCode) => hasOwnValueInGroupedSeries({ ...params, series: seriesById.get(seriesColumn.id), sirutaCode }))
    );
    if (!hasScopedValue) {
      continue;
    }

    groupAggregatesByRowId.set(groupRowId, groupAggregatesBySeriesId);

    rows.push({
      rowId: groupRowId,
      kind: 'group',
      depth: 0,
      sirutaCode: group.id,
      uatName: groupLabel,
      countyName: groupWorkspaceLabel,
      groupWorkspaceId: params.activeGroupWorkspace.id,
      groupWorkspaceLabel,
      groupId: group.id,
      groupLabel,
      primarySirutaCode,
      primaryUatName,
      memberCount: orderedMemberCodes.length,
      memberSirutaCodes: orderedMemberCodes,
      groupValuesByGroupingId: {
        [params.activeGroupWorkspace.id]: group.id,
      },
      valuesBySeriesId: groupValuesBySeriesId,
      searchText: buildSearchText([
        groupLabel,
        group.id,
        groupWorkspaceLabel,
        primaryUatName,
        ...memberMetadata.flatMap((entry) => [
          entry.sirutaCode,
          entry.metadata?.uatName,
          entry.metadata?.countyName,
          entry.metadata?.entityCui,
        ]),
      ]),
      binFilterKey: group.id,
    });

    if (params.rowMode !== 'group_rows_with_members') {
      continue;
    }

    for (const entry of memberMetadata) {
      const uatName = entry.metadata?.uatName || `UAT ${entry.sirutaCode}`;
      const countyName = entry.metadata?.countyName || params.unknownCountyLabel;
      const memberValuesBySeriesId: Record<string, string | undefined> = {};

      for (const seriesColumn of params.seriesColumns) {
        const series = seriesById.get(seriesColumn.id);
        memberValuesBySeriesId[seriesColumn.id] = params.showMemberValues
          ? resolveMemberRowSeriesValue({
              series,
              seriesId: seriesColumn.id,
              sirutaCode: entry.sirutaCode,
              valuesBySeriesId: params.valuesBySeriesId,
              domainsBySeriesId: params.domainsBySeriesId,
            })
          : undefined;
      }

      rows.push({
        rowId: getGroupMemberTableRowId(
          params.activeGroupWorkspace.id,
          group.id,
          entry.sirutaCode
        ),
        kind: 'group-member',
        parentRowId: groupRowId,
        depth: 1,
        sirutaCode: entry.sirutaCode,
        uatName,
        countyName,
        entityCui: entry.metadata?.entityCui,
        groupWorkspaceId: params.activeGroupWorkspace.id,
        groupWorkspaceLabel,
        groupId: group.id,
        groupLabel,
        primarySirutaCode,
        primaryUatName,
        memberCount: orderedMemberCodes.length,
        memberSirutaCodes: orderedMemberCodes,
        groupValuesByGroupingId: params.groupValuesBySirutaCode.get(entry.sirutaCode),
        valuesBySeriesId: memberValuesBySeriesId,
        searchText: buildSearchText([
          groupLabel,
          group.id,
          groupWorkspaceLabel,
          entry.sirutaCode,
          uatName,
          countyName,
          entry.metadata?.entityCui,
        ]),
        binFilterKey: group.id,
      });
    }
  }

  return { rows, groupAggregatesByRowId };
}

function resolveGroupRowSeriesValue(params: {
  series: MapSupportedSeries | undefined;
  resolvedUnit?: string;
  seriesId: string;
  group: MapGroup;
  groupWorkspaceId: string;
  valuesBySeriesId: MapSeriesVectorCache;
  domainsBySeriesId: MapSeriesDomainCache;
  groupValuesBySeriesId?: FinancialMapGroupValuesBySeriesId;
}): { value: string | undefined; aggregate?: ServerGroupAggregate } {
  const domain = params.domainsBySeriesId.get(params.seriesId);
  const vector = params.valuesBySeriesId.get(params.seriesId);
  if (!domain || !vector) {
    return { value: undefined };
  }

  if (domain.type === 'group') {
    return {
      value: domain.groupWorkspaceId === params.groupWorkspaceId
        ? vector.get(params.group.id)
        : undefined,
    };
  }

  const aggregation = seriesGroupAggregation(params.series, params.resolvedUnit);
  const memberAggregate = aggregateGroupMembers({
    memberCodes: getOrderedGroupMemberCodes(params.group),
    values: vector,
    aggregation,
  });
  const aggregate = aggregation === 'server'
    ? applyServerGroupValue({
        aggregate: memberAggregate,
        groupValuesBySeriesId: params.groupValuesBySeriesId,
        seriesId: params.seriesId,
        groupWorkspaceId: params.groupWorkspaceId,
        groupId: params.group.id,
      })
    : memberAggregate;
  return { value: aggregate.value, aggregate };
}

/** A locality's own value, never its group's: summed over the rows, a group's total would count once per member. */
function resolveMemberRowSeriesValue(params: {
  series: MapSupportedSeries | undefined;
  seriesId: string;
  sirutaCode: string;
  valuesBySeriesId: MapSeriesVectorCache;
  domainsBySeriesId: MapSeriesDomainCache;
}): string | undefined {
  if (params.series?.type === 'map-grouped-value-series') {
    return params.valuesBySeriesId.get(params.series.sourceSeriesId)?.get(params.sirutaCode);
  }

  const domain = params.domainsBySeriesId.get(params.seriesId);
  if (domain?.type !== 'uat') {
    return undefined;
  }

  return params.valuesBySeriesId.get(params.seriesId)?.get(params.sirutaCode);
}

/** Whether a locality has a value of its own under a grouped series whose group's total is missing; not in a group the map's filters leave out. */
function hasOwnValueInGroupedSeries(params: {
  series: MapSupportedSeries | undefined;
  sirutaCode: string;
  valuesBySeriesId: MapSeriesVectorCache;
  domainsBySeriesId: MapSeriesDomainCache;
  groupValuesBySirutaCode: Map<string, Record<string, string | undefined>>;
}): boolean {
  const { series, sirutaCode } = params;
  if (series?.type !== 'map-grouped-value-series') {
    return false;
  }
  const groupId = params.groupValuesBySirutaCode.get(sirutaCode)?.[series.groupWorkspaceId ?? ''];
  return (
    groupId !== undefined &&
    params.valuesBySeriesId.get(series.id)?.has(groupId) === true &&
    resolveMemberRowSeriesValue({ ...params, seriesId: series.id }) !== undefined
  );
}

function getOrderedGroupMemberCodes(group: MapGroup): string[] {
  const members = new Set(group.memberSirutaCodes);
  const ordered: string[] = [];
  const addMember = (sirutaCode: string | undefined) => {
    if (!sirutaCode || !members.has(sirutaCode) || ordered.includes(sirutaCode)) {
      return;
    }
    ordered.push(sirutaCode);
  };

  addMember(group.primarySirutaCode);
  for (const sirutaCode of group.memberOrder ?? []) {
    addMember(sirutaCode);
  }
  for (const sirutaCode of group.memberSirutaCodes) {
    addMember(sirutaCode);
  }
  return ordered;
}

function countUngroupedUats(params: {
  activeGroupWorkspace: MapGroupWorkspace;
  rowScopeSeriesColumns: AdvancedMapAnalyticsTableSeriesColumn[];
  mapValuesBySeriesId: MapSeriesVectorCache;
  domainsBySeriesId: MapSeriesDomainCache;
}): number {
  const groupedSirutaCodes = new Set(
    params.activeGroupWorkspace.groups.flatMap((group) => group.memberSirutaCodes)
  );
  const scopedSirutaCodes = new Set<string>();
  for (const seriesColumn of params.rowScopeSeriesColumns) {
    const domain = params.domainsBySeriesId.get(seriesColumn.id);
    if (domain?.type === 'group') {
      continue;
    }

    const vector = params.mapValuesBySeriesId.get(seriesColumn.id);
    if (!vector) {
      continue;
    }

    for (const [sirutaCode, value] of vector.entries()) {
      if (value === undefined) {
        continue;
      }
      scopedSirutaCodes.add(String(sirutaCode));
    }
  }

  let count = 0;
  for (const sirutaCode of scopedSirutaCodes) {
    if (!groupedSirutaCodes.has(sirutaCode)) {
      count += 1;
    }
  }
  return count;
}

export function compareAdvancedMapAnalyticsRowsByNameAndKey(
  left: AdvancedMapAnalyticsTableRow,
  right: AdvancedMapAnalyticsTableRow
): number {
  const nameCompare = TABLE_ROW_NAME_COLLATOR.compare(left.uatName, right.uatName);
  if (nameCompare !== 0) {
    return nameCompare;
  }

  return getAdvancedMapAnalyticsTableRowId(left).localeCompare(getAdvancedMapAnalyticsTableRowId(right));
}

function getRowScopeSeriesColumns(params: {
  seriesColumns: AdvancedMapAnalyticsTableSeriesColumn[];
  activeSeriesId?: string;
}): AdvancedMapAnalyticsTableSeriesColumn[] {
  const activeSeriesColumn = params.activeSeriesId
    ? params.seriesColumns.find((seriesColumn) => seriesColumn.id === params.activeSeriesId)
    : undefined;

  return activeSeriesColumn ? [activeSeriesColumn] : params.seriesColumns;
}

export function getAdvancedMapAnalyticsTableRowKind(row: AdvancedMapAnalyticsTableRow) {
  return row.kind ?? 'uat';
}

export function getAdvancedMapAnalyticsTableRowId(row: AdvancedMapAnalyticsTableRow): string {
  if (row.rowId) {
    return row.rowId;
  }
  if (row.kind === 'group' && row.groupWorkspaceId && row.groupId) {
    return getGroupTableRowId(row.groupWorkspaceId, row.groupId);
  }
  if (row.kind === 'group-member' && row.groupWorkspaceId && row.groupId && row.sirutaCode) {
    return getGroupMemberTableRowId(row.groupWorkspaceId, row.groupId, row.sirutaCode);
  }
  return getUatTableRowId(row.sirutaCode ?? row.uatName);
}

export function getAdvancedMapAnalyticsTableRowSearchText(row: AdvancedMapAnalyticsTableRow): string {
  return row.searchText ?? buildSearchText([
    row.uatName,
    row.countyName,
    row.sirutaCode,
    row.entityCui,
    row.groupId,
    row.groupLabel,
    row.primaryUatName,
  ]);
}

export function getAdvancedMapAnalyticsTableRowBinFilterKey(row: AdvancedMapAnalyticsTableRow): string {
  return row.binFilterKey ?? row.groupId ?? row.sirutaCode ?? getAdvancedMapAnalyticsTableRowId(row);
}

export function isAdvancedMapAnalyticsGroupedTableRowMode(rowMode: AdvancedMapAnalyticsTableRowMode): boolean {
  return rowMode !== 'uat_rows';
}

function getUatTableRowId(sirutaCode: string): string {
  return `uat:${sirutaCode}`;
}

function getGroupTableRowId(groupWorkspaceId: string, groupId: string): string {
  return `group:${groupWorkspaceId}:${groupId}`;
}

function getGroupMemberTableRowId(groupWorkspaceId: string, groupId: string, sirutaCode: string): string {
  return `group-member:${groupWorkspaceId}:${groupId}:${sirutaCode}`;
}

function buildSearchText(values: Array<string | undefined>): string {
  return values
    .map((value) => value?.trim())
    .filter((value): value is string => Boolean(value))
    .join(' ')
    .toLocaleLowerCase();
}
