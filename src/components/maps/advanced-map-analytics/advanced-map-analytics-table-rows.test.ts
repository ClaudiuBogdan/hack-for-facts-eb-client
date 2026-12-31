import { describe, expect, it } from 'vitest';
import { createDefaultAdvancedMapAnalyticsSeries, type MapGroupWorkspace } from '@/schemas/advanced-map-analytics';
import type { FinancialMapGroupValue, MapSeriesDomainCache, MapSeriesVectorCache } from '@/lib/map-series/interfaces';
import { projectGroupedValuesToSiruta } from '@/lib/map-series/grouping';
import {
  buildAdvancedMapAnalyticsTableRows,
  compareAdvancedMapAnalyticsRowsByNameAndKey,
  getDefaultAdvancedMapAnalyticsTableRowMode,
} from './advanced-map-analytics-table-rows';
import type { AdvancedMapAnalyticsTableSeriesColumn } from './advanced-map-analytics-table-types';

describe('advanced map analytics table rows', () => {
  const workspace: MapGroupWorkspace = {
    id: 'manual',
    key: 'manual',
    label: 'Manual groups',
    groups: [
      {
        id: 'grp_1',
        label: 'Group 1',
        primarySirutaCode: '1002',
        memberSirutaCodes: ['1001', '1002'],
        memberOrder: ['1001', '1002'],
      },
    ],
  };

  const sourceSeries = createDefaultAdvancedMapAnalyticsSeries('line-items-aggregated-yearly');
  sourceSeries.id = 'source';
  sourceSeries.label = 'Source';

  const groupedSeries = createDefaultAdvancedMapAnalyticsSeries('map-grouped-value-series');
  if (groupedSeries.type !== 'map-grouped-value-series') {
    throw new Error('Expected grouped value series.');
  }
  groupedSeries.id = 'grouped';
  groupedSeries.label = 'Grouped';
  groupedSeries.sourceSeriesId = sourceSeries.id;
  groupedSeries.groupWorkspaceId = workspace.id;

  const seriesColumns: AdvancedMapAnalyticsTableSeriesColumn[] = [
    { id: sourceSeries.id, label: 'Source' },
    { id: groupedSeries.id, label: 'Grouped' },
  ];

  const valuesBySeriesId: MapSeriesVectorCache = new Map([
    [
      sourceSeries.id,
      new Map([
        ['1001', "10"],
        ['1002', "15"],
        ['9999', "99"],
      ]),
    ],
    [groupedSeries.id, new Map([['grp_1', "25"]])],
  ]);

  const domainsBySeriesId: MapSeriesDomainCache = new Map([
    [sourceSeries.id, { type: 'uat' }],
    [groupedSeries.id, { type: 'group', groupWorkspaceId: workspace.id }],
  ]);

  const groupValuesBySirutaCode = new Map([
    ['1001', { manual: 'grp_1' }],
    ['1002', { manual: 'grp_1' }],
  ]);

  const uatMetadataBySirutaCode = new Map([
    ['1001', { uatName: 'Alpha', countyName: 'Alba' }],
    ['1002', { uatName: 'Beta', countyName: 'Bihor' }],
    ['8888', { uatName: 'Metadata only', countyName: 'Dolj' }],
    ['9999', { uatName: 'Ungrouped', countyName: 'Cluj' }],
  ]);

  it('defaults to grouped rows with members when a group workspace is active', () => {
    expect(getDefaultAdvancedMapAnalyticsTableRowMode({ activeGroupWorkspace: workspace }))
      .toBe('group_rows_with_members');
  });

  it('builds group rows with summed source values and direct grouped values', () => {
    const result = buildAdvancedMapAnalyticsTableRows({
      rowMode: 'group_rows',
      activeGroupWorkspace: workspace,
      seriesColumns,
      enabledSeries: [sourceSeries, groupedSeries],
      valuesBySeriesId,
      mapValuesBySeriesId: valuesBySeriesId,
      domainsBySeriesId,
      groupValuesBySirutaCode,
      uatMetadataBySirutaCode,
      activeSeriesId: sourceSeries.id,
      showMemberValues: true,
      unknownCountyLabel: 'Unknown county',
    });

    expect(result.rows).toHaveLength(1);
    expect(result.hiddenUngroupedUatCount).toBe(1);
    expect(result.rows[0]).toMatchObject({
      kind: 'group',
      groupId: 'grp_1',
      uatName: 'Group 1',
      primaryUatName: 'Beta',
      memberCount: 2,
      valuesBySeriesId: {
        source: "25",
        grouped: "25",
      },
    });
  });

  it('adds ordered member rows with raw source values', () => {
    const result = buildAdvancedMapAnalyticsTableRows({
      rowMode: 'group_rows_with_members',
      activeGroupWorkspace: workspace,
      seriesColumns,
      enabledSeries: [sourceSeries, groupedSeries],
      valuesBySeriesId,
      mapValuesBySeriesId: valuesBySeriesId,
      domainsBySeriesId,
      groupValuesBySirutaCode,
      uatMetadataBySirutaCode,
      activeSeriesId: sourceSeries.id,
      showMemberValues: true,
      unknownCountyLabel: 'Unknown county',
    });

    expect(result.rows.map((row) => row.uatName)).toEqual(['Group 1', 'Beta', 'Alpha']);
    expect(result.rows[1]).toMatchObject({
      kind: 'group-member',
      sirutaCode: '1002',
      valuesBySeriesId: {
        source: "15",
        grouped: "15",
      },
    });
    expect(result.rows[2]?.valuesBySeriesId.source).toBe('10');
  });

  it('can hide member values while keeping group totals', () => {
    const result = buildAdvancedMapAnalyticsTableRows({
      rowMode: 'group_rows_with_members',
      activeGroupWorkspace: workspace,
      seriesColumns,
      enabledSeries: [sourceSeries, groupedSeries],
      valuesBySeriesId,
      mapValuesBySeriesId: valuesBySeriesId,
      domainsBySeriesId,
      groupValuesBySirutaCode,
      uatMetadataBySirutaCode,
      activeSeriesId: sourceSeries.id,
      showMemberValues: false,
      unknownCountyLabel: 'Unknown county',
    });

    expect(result.rows[0]?.valuesBySeriesId.source).toBe('25');
    expect(result.rows[1]?.valuesBySeriesId.source).toBeUndefined();
    expect(result.rows[1]?.valuesBySeriesId.grouped).toBeUndefined();
  });

  it('excludes group rows without an active-series value', () => {
    const workspaceWithEmptyGroup: MapGroupWorkspace = {
      ...workspace,
      groups: [
        ...workspace.groups,
        {
          id: 'grp_empty',
          label: 'No active values',
          primarySirutaCode: '2001',
          memberSirutaCodes: ['2001'],
          memberOrder: ['2001'],
        },
      ],
    };

    const result = buildAdvancedMapAnalyticsTableRows({
      rowMode: 'group_rows_with_members',
      activeGroupWorkspace: workspaceWithEmptyGroup,
      seriesColumns,
      enabledSeries: [sourceSeries, groupedSeries],
      valuesBySeriesId,
      mapValuesBySeriesId: valuesBySeriesId,
      domainsBySeriesId,
      groupValuesBySirutaCode,
      uatMetadataBySirutaCode: new Map([
        ...uatMetadataBySirutaCode,
        ['2001', { uatName: 'No value UAT', countyName: 'Iași' }],
      ]),
      activeSeriesId: sourceSeries.id,
      showMemberValues: true,
      unknownCountyLabel: 'Unknown county',
    });

    expect(result.rows.map((row) => row.groupId)).toEqual(['grp_1', 'grp_1', 'grp_1']);
  });

  it('does not show partial group rows after group-aware filtering', () => {
    const workspaceWithTwoGroups: MapGroupWorkspace = {
      ...workspace,
      groups: [
        ...workspace.groups,
        {
          id: 'grp_2',
          label: 'Group 2',
          primarySirutaCode: '2001',
          memberSirutaCodes: ['2001'],
          memberOrder: ['2001'],
        },
      ],
    };
    const filteredValuesBySeriesId: MapSeriesVectorCache = new Map([
      [sourceSeries.id, new Map([['2001', "489"]])],
    ]);

    const result = buildAdvancedMapAnalyticsTableRows({
      rowMode: 'group_rows_with_members',
      activeGroupWorkspace: workspaceWithTwoGroups,
      seriesColumns: [{ id: sourceSeries.id, label: 'Source' }],
      enabledSeries: [sourceSeries],
      valuesBySeriesId: filteredValuesBySeriesId,
      mapValuesBySeriesId: filteredValuesBySeriesId,
      domainsBySeriesId,
      groupValuesBySirutaCode: new Map([
        ...groupValuesBySirutaCode,
        ['2001', { manual: 'grp_2' }],
      ]),
      uatMetadataBySirutaCode: new Map([
        ...uatMetadataBySirutaCode,
        ['2001', { uatName: 'Gamma', countyName: 'Galați' }],
      ]),
      activeSeriesId: sourceSeries.id,
      showMemberValues: true,
      unknownCountyLabel: 'Unknown county',
    });

    expect(result.rows.map((row) => row.groupId)).toEqual(['grp_2', 'grp_2']);
    expect(result.rows[0]).toMatchObject({
      kind: 'group',
      groupId: 'grp_2',
      valuesBySeriesId: {
        source: "489",
      },
    });
  });

  it('sums the members with a value and counts them on a group row', () => {
    const partialValuesBySeriesId: MapSeriesVectorCache = new Map([
      [sourceSeries.id, new Map([['1001', '10']])],
    ]);

    const result = buildAdvancedMapAnalyticsTableRows({
      rowMode: 'group_rows',
      activeGroupWorkspace: workspace,
      seriesColumns: [{ id: sourceSeries.id, label: 'Source' }],
      enabledSeries: [sourceSeries],
      valuesBySeriesId: partialValuesBySeriesId,
      mapValuesBySeriesId: partialValuesBySeriesId,
      domainsBySeriesId,
      groupValuesBySirutaCode,
      uatMetadataBySirutaCode,
      activeSeriesId: sourceSeries.id,
      showMemberValues: true,
      unknownCountyLabel: 'Unknown county',
    });

    expect(result.rows).toHaveLength(1);
    expect(result.rows[0]?.valuesBySeriesId.source).toBe('10');
    expect(result.groupAggregatesByRowId.get(result.rows[0]?.rowId ?? '')?.source).toEqual({
      value: '10',
      membersWithValue: 1,
      memberCount: 2,
      status: 'partial',
    });
  });

  it('keeps a group row whose series cannot be added, without a total', () => {
    const insSeries = { ...createDefaultAdvancedMapAnalyticsSeries('ins-series'), id: 'rate', unit: '%' };
    const rateValuesBySeriesId: MapSeriesVectorCache = new Map([
      [insSeries.id, new Map([['1001', '12.5'], ['1002', '7.5']])],
    ]);

    const result = buildAdvancedMapAnalyticsTableRows({
      rowMode: 'group_rows',
      activeGroupWorkspace: workspace,
      seriesColumns: [{ id: insSeries.id, label: 'Rate' }],
      enabledSeries: [insSeries],
      valuesBySeriesId: rateValuesBySeriesId,
      mapValuesBySeriesId: rateValuesBySeriesId,
      domainsBySeriesId: new Map([[insSeries.id, { type: 'uat' }]]),
      groupValuesBySirutaCode,
      uatMetadataBySirutaCode,
      activeSeriesId: insSeries.id,
      showMemberValues: true,
      unknownCountyLabel: 'Unknown county',
    });

    expect(result.rows).toHaveLength(1);
    expect(result.rows[0]?.valuesBySeriesId.rate).toBeUndefined();
    expect(result.groupAggregatesByRowId.get(result.rows[0]?.rowId ?? '')?.rate?.status).toBe('not_additive');
  });

  describe('takes a per-inhabitant group value from the server', () => {
    const perCapitaBase = createDefaultAdvancedMapAnalyticsSeries('line-items-aggregated-yearly');
    if (perCapitaBase.type !== 'line-items-aggregated-yearly') throw new Error('Invalid fixture');
    const perCapitaSeries = { ...perCapitaBase, id: 'perCapita', filter: { ...perCapitaBase.filter, normalization: 'per_capita' as const } };
    const perCapitaValues: MapSeriesVectorCache = new Map([[perCapitaSeries.id, new Map([['1001', '10']])]]);
    const serverValue = (groupWorkspaceId: string, value: string | null, unavailableReason?: FinancialMapGroupValue['unavailableReason']): FinancialMapGroupValue => ({
      groupWorkspaceId, groupId: 'grp_1', sourceSeriesId: perCapitaSeries.id, memberTerritoryCodes: ['1001', '1002'],
      value, unit: 'RON/capita', missingYears: [], ...(unavailableReason ? { unavailableReason } : {}),
    });
    const build = (value: FinancialMapGroupValue) => buildAdvancedMapAnalyticsTableRows({
      rowMode: 'group_rows',
      activeGroupWorkspace: workspace,
      seriesColumns: [{ id: perCapitaSeries.id, label: 'Per inhabitant' }],
      enabledSeries: [perCapitaSeries],
      valuesBySeriesId: perCapitaValues,
      mapValuesBySeriesId: perCapitaValues,
      domainsBySeriesId: new Map([[perCapitaSeries.id, { type: 'uat' }]]),
      groupValuesBySirutaCode,
      uatMetadataBySirutaCode,
      activeSeriesId: perCapitaSeries.id,
      showMemberValues: true,
      unknownCountyLabel: 'Unknown county',
      groupValuesBySeriesId: new Map([[perCapitaSeries.id, new Map([['grp_1', value]])]]),
    });

    it('with the member counts of the shown values', () => {
      const result = build(serverValue(workspace.id, '4.5'));
      expect(result.rows[0]?.valuesBySeriesId.perCapita).toBe('4.5');
      expect(result.groupAggregatesByRowId.get(result.rows[0]?.rowId ?? '')?.perCapita).toEqual({
        value: '4.5',
        membersWithValue: 1,
        memberCount: 2,
        status: 'partial',
      });
    });

    it('with the reason when the server has no value', () => {
      const result = build(serverValue(workspace.id, null, 'source_filtered_member'));
      expect(result.rows[0]?.valuesBySeriesId.perCapita).toBeUndefined();
      expect(result.groupAggregatesByRowId.get(result.rows[0]?.rowId ?? '')?.perCapita).toMatchObject({
        value: undefined,
        unavailableReason: 'source_filtered_member',
      });
    });

    it('never from another group set with the same group id', () => {
      const result = build(serverValue('elsewhere', '4.5'));
      expect(result.rows[0]?.valuesBySeriesId.perCapita).toBeUndefined();
    });
  });

  it('reads the column unit of an INS series with no unit of its own', () => {
    const insSeries = { ...createDefaultAdvancedMapAnalyticsSeries('ins-series'), id: 'rate', unit: '' };
    const rateValuesBySeriesId: MapSeriesVectorCache = new Map([
      [insSeries.id, new Map([['1001', '12.5'], ['1002', '7.5']])],
    ]);

    const result = buildAdvancedMapAnalyticsTableRows({
      rowMode: 'group_rows',
      activeGroupWorkspace: workspace,
      seriesColumns: [{ id: insSeries.id, label: 'Rate', unit: '%' }],
      enabledSeries: [insSeries],
      valuesBySeriesId: rateValuesBySeriesId,
      mapValuesBySeriesId: rateValuesBySeriesId,
      domainsBySeriesId: new Map([[insSeries.id, { type: 'uat' }]]),
      groupValuesBySirutaCode,
      uatMetadataBySirutaCode,
      activeSeriesId: insSeries.id,
      showMemberValues: true,
      unknownCountyLabel: 'Unknown county',
    });

    expect(result.rows[0]?.valuesBySeriesId.rate).toBeUndefined();
  });

  it('counts only active ungrouped UAT rows as hidden in grouped modes', () => {
    const sparseSourceValues: MapSeriesVectorCache = new Map([
      [sourceSeries.id, new Map([['9999', "99"]])],
      [groupedSeries.id, new Map()],
    ]);

    const result = buildAdvancedMapAnalyticsTableRows({
      rowMode: 'group_rows',
      activeGroupWorkspace: workspace,
      seriesColumns,
      enabledSeries: [sourceSeries, groupedSeries],
      valuesBySeriesId: sparseSourceValues,
      mapValuesBySeriesId: sparseSourceValues,
      domainsBySeriesId,
      groupValuesBySirutaCode,
      uatMetadataBySirutaCode,
      activeSeriesId: sourceSeries.id,
      showMemberValues: true,
      unknownCountyLabel: 'Unknown county',
    });

    expect(result.rows).toEqual([]);
    expect(result.hiddenUngroupedUatCount).toBe(1);
  });

  it('gives each UAT its own value in UAT rows, never its group’s, so that the rows add up once', () => {
    const { rows } = buildAdvancedMapAnalyticsTableRows({
      rowMode: 'uat_rows',
      activeGroupWorkspace: workspace,
      seriesColumns,
      enabledSeries: [sourceSeries, groupedSeries],
      valuesBySeriesId,
      mapValuesBySeriesId: valuesBySeriesId,
      domainsBySeriesId,
      groupValuesBySirutaCode,
      uatMetadataBySirutaCode,
      activeSeriesId: sourceSeries.id,
      showMemberValues: true,
      unknownCountyLabel: 'Unknown county',
    });

    expect(rows.map((row) => [row.sirutaCode, row.valuesBySeriesId])).toEqual([
      ['1001', { source: '10', grouped: '10' }],
      ['1002', { source: '15', grouped: '15' }],
      ['9999', { source: '99', grouped: '99' }],
    ]);
  });

  it.each(['uat_rows', 'group_rows_with_members'] as const)('keeps the members of a group whose total is missing, with their own values (%s)', (rowMode) => {
    const build = (groupedValues: Map<string, string | undefined>) => {
      const values: MapSeriesVectorCache = new Map([[sourceSeries.id, valuesBySeriesId.get(sourceSeries.id)!], [groupedSeries.id, groupedValues]]);
      return buildAdvancedMapAnalyticsTableRows({
        rowMode,
        activeGroupWorkspace: workspace,
        seriesColumns: [{ id: groupedSeries.id, label: 'Grouped' }],
        // The source is switched off: its values are there, the series is not among the enabled ones.
        enabledSeries: [groupedSeries],
        valuesBySeriesId: values,
        mapValuesBySeriesId: projectGroupedValuesToSiruta({ valuesBySeriesId: values, domainsBySeriesId, groupWorkspaces: [workspace] }),
        domainsBySeriesId,
        groupValuesBySirutaCode,
        uatMetadataBySirutaCode,
        activeSeriesId: groupedSeries.id,
        showMemberValues: true,
        unknownCountyLabel: 'Unknown county',
      }).rows.filter((row) => row.kind !== 'group').map((row) => [row.sirutaCode, row.valuesBySeriesId.grouped]).sort();
    };

    expect(build(new Map([['grp_1', undefined]]))).toEqual([['1001', '10'], ['1002', '15']]);
    // The map's filters took the group out: its members go with it.
    expect(build(new Map())).toEqual([]);
  });

  it('sorts UAT rows by base-sensitive names with row id fallback', () => {
    const first = {
      rowId: 'uat:1001',
      kind: 'uat',
      depth: 0,
      sirutaCode: '1001',
      uatName: 'Éclair',
      countyName: 'Alba',
      valuesBySeriesId: {},
      binFilterKey: '1001',
    } as const;
    const second = {
      rowId: 'uat:1002',
      kind: 'uat',
      depth: 0,
      sirutaCode: '1002',
      uatName: 'Eclair',
      countyName: 'Alba',
      valuesBySeriesId: {},
      binFilterKey: '1002',
    } as const;

    expect(compareAdvancedMapAnalyticsRowsByNameAndKey(first, second)).toBeLessThan(0);
    expect(compareAdvancedMapAnalyticsRowsByNameAndKey(second, first)).toBeGreaterThan(0);
  });
});
