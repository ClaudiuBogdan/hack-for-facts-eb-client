import { describe, expect, it } from 'vitest';
import {
  MapGroupedValueSeriesConfigurationSchema,
  createDefaultAdvancedMapAnalyticsSeries,
  type MapGroupWorkspace,
  type MapSupportedSeries,
} from '@/schemas/advanced-map-analytics';
import type { FinancialMapGroupValue, MapSeriesDomainCache, MapSeriesVectorCache } from '@/lib/map-series/interfaces';
import {
  buildActiveMapRenderUnitContext,
  buildManualGroupDisplayValuesBySeriesId,
  resolveShownValue,
} from './map-analytics-render-units';

const workspace: MapGroupWorkspace = {
  id: 'manual',
  key: 'manual',
  label: 'Manual groups',
  groups: [{ id: 'grp_1', label: 'Group 1', memberSirutaCodes: ['1001', '1002', '1003'] }],
};
const sourceSeries = { ...createDefaultAdvancedMapAnalyticsSeries('line-items-aggregated-yearly'), id: 'source' };
const valuesBySeriesId: MapSeriesVectorCache = new Map([
  ['source', new Map([['1001', '10'], ['1002', undefined], ['1003', '5']])],
]);
const domainsBySeriesId: MapSeriesDomainCache = new Map([['source', { type: 'uat' }]]);

describe('the value a place shows', () => {
  const own = { seriesId: 's', valuesBySeriesId: new Map([['s', new Map([['1', '12'], ['3', '7']])]]), domainsBySeriesId: new Map(), groupValuesBySirutaCode: new Map() }
  const displayValuesBySeriesId = new Map([['s', new Map([['1', undefined], ['2', '40']])]])

  it('is its group’s, a missing one included, and its own outside the groups', () => {
    expect(resolveShownValue({ ...own, displayValuesBySeriesId, sirutaCode: '1' })).toBeUndefined()
    expect(resolveShownValue({ ...own, displayValuesBySeriesId, sirutaCode: '2' })).toBe('40')
    expect(resolveShownValue({ ...own, displayValuesBySeriesId, sirutaCode: '3' })).toBe('7')
    expect(resolveShownValue({ ...own, displayValuesBySeriesId: undefined, sirutaCode: '1' })).toBe('12')
  })
})

describe('map analytics render units', () => {
  it('sums the members with a value and counts them on the render unit', () => {
    const context = buildActiveMapRenderUnitContext({
      activeSeriesId: 'source',
      activeSeries: sourceSeries,
      activeGroupWorkspaceId: workspace.id,
      groupWorkspaces: [workspace],
      valuesBySeriesId,
      mapValuesBySeriesId: valuesBySeriesId,
      domainsBySeriesId,
    });

    expect(context?.renderUnitsById.get('grp_1')).toMatchObject({ value: '15', membersWithValue: 2, memberCount: 3 });
    expect(context?.valueBySirutaCode.get('1002')).toBe('15');
  });

  it('never sums a series that cannot be added', () => {
    const rateSeries = { ...createDefaultAdvancedMapAnalyticsSeries('ins-series'), id: 'rate', unit: '%' };
    const rateValues: MapSeriesVectorCache = new Map([['rate', new Map([['1001', '10'], ['1002', '2'], ['1003', '5']])]]);
    const context = buildActiveMapRenderUnitContext({
      activeSeriesId: 'rate',
      activeSeries: rateSeries,
      activeGroupWorkspaceId: workspace.id,
      groupWorkspaces: [workspace],
      valuesBySeriesId: rateValues,
      mapValuesBySeriesId: rateValues,
      domainsBySeriesId: new Map([['rate', { type: 'uat' }]]),
    });

    expect(context?.renderUnitsById.get('grp_1')).toMatchObject({ value: undefined, membersWithValue: 3, memberCount: 3 });
  });

  it('never sums a calculation in % (its operands\' unit), whatever its source (Astra 2)', () => {
    const calculation = { ...createDefaultAdvancedMapAnalyticsSeries('aggregated-series-calculation'), id: 'calc', unit: '' } as MapSupportedSeries;
    const calcValues: MapSeriesVectorCache = new Map([['calc', new Map([['1001', '10'], ['1002', '20'], ['1003', '5']])]]);
    const context = buildActiveMapRenderUnitContext({
      activeSeriesId: 'calc',
      activeSeries: calculation,
      activeSeriesUnit: '%',
      activeGroupWorkspaceId: workspace.id,
      groupWorkspaces: [workspace],
      valuesBySeriesId: calcValues,
      mapValuesBySeriesId: calcValues,
      domainsBySeriesId: new Map([['calc', { type: 'uat' }]]),
    });

    expect(context?.renderUnitsById.get('grp_1')).toMatchObject({ value: undefined, membersWithValue: 3, memberCount: 3 });
  });

  it('reads the resolved unit of an INS series with no unit of its own', () => {
    const rateSeries = { ...createDefaultAdvancedMapAnalyticsSeries('ins-series'), id: 'rate', unit: '' };
    const rateValues: MapSeriesVectorCache = new Map([['rate', new Map([['1001', '10'], ['1002', '2'], ['1003', '5']])]]);
    const context = buildActiveMapRenderUnitContext({
      activeSeriesId: 'rate',
      activeSeries: rateSeries,
      activeSeriesUnit: '%',
      activeGroupWorkspaceId: workspace.id,
      groupWorkspaces: [workspace],
      valuesBySeriesId: rateValues,
      mapValuesBySeriesId: rateValues,
      domainsBySeriesId: new Map([['rate', { type: 'uat' }]]),
    });

    expect(context?.renderUnitsById.get('grp_1')?.value).toBeUndefined();
  });

  describe('counts the source members of a grouped series', () => {
    const groupedSeries = MapGroupedValueSeriesConfigurationSchema.parse({
      id: 'grouped',
      type: 'map-grouped-value-series',
      sourceSeriesId: 'source',
      groupWorkspaceId: workspace.id,
    });
    // The source is disabled or filtered: only the grouped series is in the displayed vectors.
    const displayedValues: MapSeriesVectorCache = new Map([['grouped', new Map([['grp_1', '15']])]]);
    const groupedDomains: MapSeriesDomainCache = new Map([
      ...domainsBySeriesId,
      ['grouped', { type: 'group', groupWorkspaceId: workspace.id }],
    ]);

    it('from the unfiltered source values', () => {
      const context = buildActiveMapRenderUnitContext({
        activeSeriesId: 'grouped',
        activeSeries: groupedSeries,
        groupWorkspaces: [workspace],
        valuesBySeriesId: displayedValues,
        mapValuesBySeriesId: new Map(),
        unfilteredValuesBySeriesId: new Map([...valuesBySeriesId, ...displayedValues]),
        domainsBySeriesId: groupedDomains,
      });

      expect(context?.renderUnitsById.get('grp_1')).toMatchObject({ value: '15', membersWithValue: 2, memberCount: 3 });
    });

    it('not as zero when the source values are unknown', () => {
      const context = buildActiveMapRenderUnitContext({
        activeSeriesId: 'grouped',
        activeSeries: groupedSeries,
        groupWorkspaces: [workspace],
        valuesBySeriesId: displayedValues,
        mapValuesBySeriesId: new Map(),
        domainsBySeriesId: groupedDomains,
      });

      expect(context?.renderUnitsById.get('grp_1')?.value).toBe('15');
      expect(context?.renderUnitsById.get('grp_1')?.membersWithValue).toBeUndefined();
    });
  });

  it('reads the resolved unit for display values of an INS series with no unit of its own', () => {
    const rateSeries = { ...createDefaultAdvancedMapAnalyticsSeries('ins-series'), id: 'rate', unit: '' };
    const rateValues: MapSeriesVectorCache = new Map([['rate', new Map([['1001', '10'], ['1002', '2'], ['1003', '5']])]]);
    const display = buildManualGroupDisplayValuesBySeriesId({
      activeGroupWorkspaceId: workspace.id,
      groupWorkspaces: [workspace],
      enabledSeries: [rateSeries],
      valuesBySeriesId: rateValues,
      mapValuesBySeriesId: rateValues,
      domainsBySeriesId: new Map([['rate', { type: 'uat' }]]),
      unitsBySeriesId: new Map([['rate', '%']]),
    });

    expect(display?.get('rate')?.has('1001')).toBe(true);
    expect(display?.get('rate')?.get('1001')).toBeUndefined();
  });

  describe('takes a per-inhabitant group value from the server', () => {
    const perCapitaBase = createDefaultAdvancedMapAnalyticsSeries('line-items-aggregated-yearly');
    if (perCapitaBase.type !== 'line-items-aggregated-yearly') throw new Error('Invalid fixture');
    const perCapitaSeries = { ...perCapitaBase, id: 'source', filter: { ...perCapitaBase.filter, normalization: 'per_capita' as const } };
    const serverValue = (groupWorkspaceId: string, value: string | null, unavailableReason?: FinancialMapGroupValue['unavailableReason']): FinancialMapGroupValue => ({
      groupWorkspaceId, groupId: 'grp_1', sourceSeriesId: 'source', memberTerritoryCodes: ['1001', '1002', '1003'],
      value, unit: 'RON/capita', missingYears: [], ...(unavailableReason ? { unavailableReason } : {}),
    });
    const build = (value: FinancialMapGroupValue) => buildActiveMapRenderUnitContext({
      activeSeriesId: 'source',
      activeSeries: perCapitaSeries,
      activeGroupWorkspaceId: workspace.id,
      groupWorkspaces: [workspace],
      valuesBySeriesId,
      mapValuesBySeriesId: valuesBySeriesId,
      domainsBySeriesId,
      groupValuesBySeriesId: new Map([['source', new Map([['grp_1', value]])]]),
    });

    it('with the member counts of the shown values', () => {
      const context = build(serverValue(workspace.id, '7.25'));
      expect(context?.renderUnitsById.get('grp_1')).toMatchObject({ value: '7.25', membersWithValue: 2, memberCount: 3 });
      expect(context?.valueBySirutaCode.get('1002')).toBe('7.25');
    });

    it('with the reason when the server has no value', () => {
      const context = build(serverValue(workspace.id, null, 'source_unavailable_member'));
      expect(context?.renderUnitsById.get('grp_1')).toMatchObject({ value: undefined, unavailableReason: 'source_unavailable_member' });
    });

    it('never from another group set with the same group id', () => {
      const context = build(serverValue('elsewhere', '7.25'));
      expect(context?.renderUnitsById.get('grp_1')?.value).toBeUndefined();
    });

    it('in the display values of every member', () => {
      const display = buildManualGroupDisplayValuesBySeriesId({
        activeGroupWorkspaceId: workspace.id,
        groupWorkspaces: [workspace],
        enabledSeries: [perCapitaSeries],
        valuesBySeriesId,
        mapValuesBySeriesId: valuesBySeriesId,
        domainsBySeriesId,
        groupValuesBySeriesId: new Map([['source', new Map([['grp_1', serverValue(workspace.id, '7.25')]])]]),
      });
      expect(display?.get('source')?.get('1002')).toBe('7.25');
    });

    it('not when no member of the group has a shown value', () => {
      const filtered: MapSeriesVectorCache = new Map([['source', new Map()]]);
      const context = buildActiveMapRenderUnitContext({
        activeSeriesId: 'source',
        activeSeries: perCapitaSeries,
        activeGroupWorkspaceId: workspace.id,
        groupWorkspaces: [workspace],
        valuesBySeriesId: filtered,
        mapValuesBySeriesId: filtered,
        domainsBySeriesId,
        groupValuesBySeriesId: new Map([['source', new Map([['grp_1', serverValue(workspace.id, '7.25')]])]]),
      });
      expect(context?.renderUnitsById.get('grp_1')).toMatchObject({ value: undefined, membersWithValue: 0 });
    });
  });

  it('shows the partial group total on every member', () => {
    const display = buildManualGroupDisplayValuesBySeriesId({
      activeGroupWorkspaceId: workspace.id,
      groupWorkspaces: [workspace],
      enabledSeries: [sourceSeries],
      valuesBySeriesId,
      mapValuesBySeriesId: valuesBySeriesId,
      domainsBySeriesId,
    });

    expect(display?.get('source')?.get('1002')).toBe('15');
  });
});
