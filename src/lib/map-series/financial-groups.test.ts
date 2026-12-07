import { describe, expect, it } from 'vitest';
import { createDefaultAdvancedMapAnalyticsSeries, type MapGroupWorkspace } from '@/schemas/advanced-map-analytics';
import { buildFinancialMapGroups, matchesFinancialMapGroups } from './financial-groups';
import { advancedMapAnalyticsSeriesDataQueryOptions } from '@/hooks/useAdvancedMapAnalyticsSeriesData';
import { calculateMapSeriesValues } from './calculation';

function fixture() {
  const source = createDefaultAdvancedMapAnalyticsSeries('line-items-aggregated-yearly');
  if (source.type !== 'line-items-aggregated-yearly') throw Error('Invalid fixture');
  source.filter.normalization = 'per_capita';
  const grouped = createDefaultAdvancedMapAnalyticsSeries('map-grouped-value-series');
  if (grouped.type !== 'map-grouped-value-series') throw Error('Invalid fixture');
  grouped.sourceSeriesId = source.id;
  grouped.groupWorkspaceId = 'workspace';
  grouped.aggregation = 'sum';
  const workspace: MapGroupWorkspace = { id: 'workspace', key: 'custom', label: 'Custom', groups: [{ id: 'g', label: 'Group', memberSirutaCodes: ['A','B'] }] };
  return { source, grouped, workspace };
}
describe('financial map group integration', () => {
  it('uses the native union value instead of adding displayed per-capita cells', () => {
    const { source, grouped, workspace } = fixture();
    const series = [source, grouped];
    const requests = buildFinancialMapGroups(series, [workspace]);
    expect(requests).toHaveLength(1);
    const values = [{ ...requests[0], value: '15', unit: 'RON/capita', missingYears: [] }];
    const result = calculateMapSeriesValues({ series, groupWorkspaces: [workspace], baseValuesBySeriesId: new Map([[source.id, new Map([['A','10'],['B','10']])]]), financialGroupValues: values });
    expect(result.valuesBySeriesId.get(grouped.id)?.get('g')).toBe('15');
    expect(matchesFinancialMapGroups(requests, values)).toBe(true);
    expect(matchesFinancialMapGroups([{ ...requests[0], memberTerritoryCodes: ['A'] }], values)).toBe(false);
  });
  it('does not fall back to a sum of ratios when server group values are absent', () => {
    const { source, grouped, workspace } = fixture();
    const result = calculateMapSeriesValues({ series: [source, grouped], groupWorkspaces: [workspace], baseValuesBySeriesId: new Map([[source.id, new Map([['A','10'],['B','10']])]]) });
    expect(result.valuesBySeriesId.get(grouped.id)?.get('g')).toBeUndefined();
    expect(result.warnings.some(warning => warning.type === 'missing_population')).toBe(true);
  });
  it('does not sum calculated descendants of financial per-capita values', () => {
    const { source, grouped, workspace } = fixture();
    const calculation = createDefaultAdvancedMapAnalyticsSeries('aggregated-series-calculation');
    if (calculation.type !== 'aggregated-series-calculation') throw Error('Invalid fixture');
    calculation.calculation = { op: 'multiply', args: [source.id, 2] };
    grouped.sourceSeriesId = calculation.id;
    const series = [source, calculation, grouped];
    const result = calculateMapSeriesValues({ series, groupWorkspaces: [workspace], baseValuesBySeriesId: new Map([[source.id, new Map([['A','10'],['B','10']])]]) });
    expect(result.valuesBySeriesId.get(calculation.id)?.get('A')).toBe('20');
    expect(result.valuesBySeriesId.get(grouped.id)?.get('g')).toBeUndefined();
    expect(buildFinancialMapGroups(series, [workspace])).toEqual([]);
  });
  it('separates live queries when only group membership changes', () => {
    const { source, grouped, workspace } = fixture();
    const series = [source, grouped];
    const before = advancedMapAnalyticsSeriesDataQueryOptions({ series, groupWorkspaces: [workspace] });
    const after = advancedMapAnalyticsSeriesDataQueryOptions({ series, groupWorkspaces: [{ ...workspace, groups: [{ ...workspace.groups[0], memberSirutaCodes: ['A'] }] }] });
    expect(before.queryKey).not.toEqual(after.queryKey);
  });
  it('requests the active group set for a per-inhabitant series', () => {
    const { source } = fixture();
    const active: MapGroupWorkspace = { id: 'active', key: 'custom', label: 'Active', groups: [
      { id: 'g1', label: 'One', memberSirutaCodes: ['B', 'A'] },
      { id: 'g2', label: 'Two', memberSirutaCodes: ['C'] },
    ] };
    const requests = buildFinancialMapGroups([source], [active], 'active');
    expect(requests).toEqual([
      { groupWorkspaceId: 'active', groupId: 'g1', sourceSeriesId: source.id, memberTerritoryCodes: ['A', 'B'] },
      { groupWorkspaceId: 'active', groupId: 'g2', sourceSeriesId: source.id, memberTerritoryCodes: ['C'] },
    ]);
    expect(buildFinancialMapGroups([source], [active])).toEqual([]);
    expect(buildFinancialMapGroups([{ ...source, enabled: false }], [active], 'active')).toEqual([]);
    expect(buildFinancialMapGroups([{ ...source, filter: { ...source.filter, normalization: 'total' } }], [active], 'active')).toEqual([]);
  });
  it('adds active-set requests by whole series within the server limit of 256 groups', () => {
    const { source } = fixture();
    const second = { ...source, id: `${source.id}-second` };
    const groups = Array.from({ length: 200 }, (_, index) => ({ id: `g${index}`, label: `G${index}`, memberSirutaCodes: [`S${index}`] }));
    const active: MapGroupWorkspace = { id: 'active', key: 'custom', label: 'Active', groups };
    const requests = buildFinancialMapGroups([source, second], [active], 'active');
    expect(requests).toHaveLength(200);
    expect(new Set(requests.map(request => request.sourceSeriesId)).size).toBe(1);
  });
  it('changes the live query with the active group set, for UAT maps only', () => {
    const { source, workspace } = fixture();
    const other: MapGroupWorkspace = { ...workspace, id: 'other' };
    const options = (activeGroupWorkspaceId: string | undefined, granularity: 'UAT' | 'County' = 'UAT') =>
      advancedMapAnalyticsSeriesDataQueryOptions({ series: [source], groupWorkspaces: [workspace, other], activeGroupWorkspaceId, granularity }).queryKey;
    expect(options('workspace')).not.toEqual(options(undefined));
    expect(options('workspace')).not.toEqual(options('other'));
    expect(options('workspace', 'County')).toEqual(options(undefined, 'County'));
  });
  it('keeps first-observation and additive nominal groups local', () => {
    const { source, grouped, workspace } = fixture();
    grouped.aggregation = 'first';
    expect(buildFinancialMapGroups([source, grouped], [workspace])).toEqual([]);
    grouped.aggregation = 'sum'; source.filter.normalization = 'total';
    expect(buildFinancialMapGroups([source, grouped], [workspace])).toEqual([]);
  });
});
