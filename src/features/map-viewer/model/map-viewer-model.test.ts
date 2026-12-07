import { describe, expect, it } from 'vitest';
import {
  MapGroupWorkspaceSchema,
  MapSupportedSeriesSchema,
  createDefaultAdvancedMapAnalyticsSeries,
  type MapGroupWorkspace,
  type MapSupportedSeries,
} from '@/schemas/advanced-map-analytics';
import type { FinancialMapGroupValue, MapSeriesDomainCache, MapSeriesVectorCache } from '@/lib/map-series/interfaces';
import { buildActiveMapRenderUnitContext } from '@/features/advanced-map-analytics/components/map-analytics-render-units';
import { buildGroupAggregates, colouringGroupWorkspace, resolveViewerActiveSeriesId, selectChoosableSeries, selectViewSeries } from './map-viewer-model';

function execution(id: string, extra: Partial<{ groupWorkspaceId: string; enabled: boolean; normalization: 'total' | 'per_capita' }> = {}): MapSupportedSeries {
  const series = createDefaultAdvancedMapAnalyticsSeries('line-items-aggregated-yearly');
  if (series.type !== 'line-items-aggregated-yearly') throw new Error('Expected an execution series.');
  return {
    ...series,
    id,
    enabled: extra.enabled ?? true,
    ...(extra.groupWorkspaceId ? { groupWorkspaceId: extra.groupWorkspaceId } : {}),
    filter: { ...series.filter, normalization: extra.normalization ?? 'total' },
  };
}

function grouped(id: string, sourceSeriesId: string, groupWorkspaceId: string, enabled = true): MapSupportedSeries {
  return MapSupportedSeriesSchema.parse({ type: 'map-grouped-value-series', id, sourceSeriesId, groupWorkspaceId, enabled, aggregation: 'sum' });
}

const workspace: MapGroupWorkspace = MapGroupWorkspaceSchema.parse({
  id: 'ws',
  key: 'ws',
  label: 'Workspace',
  groups: [
    { id: 'g-partial', label: 'Partial', memberSirutaCodes: ['1', '2', '3'] },
    { id: 'g-none', label: 'None', memberSirutaCodes: ['4', '179132'] },
  ],
});

describe('selectViewSeries', () => {
  it('keeps the enabled series of the active group set only, as the editor does', () => {
    const series = [
      execution('plain'),
      execution('in-ws', { groupWorkspaceId: 'ws' }),
      execution('in-ws-off', { groupWorkspaceId: 'ws', enabled: false }),
      execution('other-ws', { groupWorkspaceId: 'other' }),
    ];
    expect(selectViewSeries(series, 'ws').map((entry) => entry.id)).toEqual(['in-ws']);
    expect(selectViewSeries(series, undefined).map((entry) => entry.id)).toEqual(['plain']);
  });
});

describe('selectChoosableSeries', () => {
  it('offers the active set\'s enabled series and those of no set, never another set\'s', () => {
    const series = [
      execution('plain'),
      execution('plain-off', { enabled: false }),
      execution('in-ws', { groupWorkspaceId: 'ws' }),
      execution('other-ws', { groupWorkspaceId: 'other' }),
    ];
    expect(selectChoosableSeries(series, 'ws').map((entry) => entry.id)).toEqual(['plain', 'in-ws']);
    expect(selectChoosableSeries(series, undefined).map((entry) => entry.id)).toEqual(['plain']);
  });
});

describe('colouringGroupWorkspace', () => {
  it('colours by group under a series of the set (or none), per UAT under a series of no set', () => {
    expect(colouringGroupWorkspace(workspace, execution('in-ws', { groupWorkspaceId: 'ws' }))).toBe(workspace);
    expect(colouringGroupWorkspace(workspace, undefined)).toBe(workspace);
    expect(colouringGroupWorkspace(workspace, execution('plain'))).toBeUndefined();
    expect(colouringGroupWorkspace(undefined, execution('plain'))).toBeUndefined();
  });
});

describe('resolveViewerActiveSeriesId', () => {
  it('honours a requested series the reader may choose, but never defaults outside the view (ME-40)', () => {
    const view = [execution('in-ws', { groupWorkspaceId: 'ws' })];
    const choosable = [execution('plain'), ...view];
    expect(resolveViewerActiveSeriesId({ viewSeries: view, choosableSeries: choosable, savedActiveSeriesId: 'plain', requestedSeriesId: 'plain' })).toBe('plain');
    expect(resolveViewerActiveSeriesId({ viewSeries: view, choosableSeries: choosable, savedActiveSeriesId: 'plain' })).toBe('in-ws');
    expect(resolveViewerActiveSeriesId({ viewSeries: [], choosableSeries: [execution('plain')], savedActiveSeriesId: 'plain' })).toBeUndefined();
  });

  const viewSeries = [execution('a', { groupWorkspaceId: 'ws' }), execution('b', { groupWorkspaceId: 'ws' })];

  it('keeps the saved active series when it is in the view', () => {
    expect(resolveViewerActiveSeriesId({ viewSeries, savedActiveSeriesId: 'b' })).toBe('b');
  });

  it('prefers a requested series of the view, and ignores one outside it', () => {
    expect(resolveViewerActiveSeriesId({ viewSeries, savedActiveSeriesId: 'b', requestedSeriesId: 'a' })).toBe('a');
    expect(resolveViewerActiveSeriesId({ viewSeries, savedActiveSeriesId: 'b', requestedSeriesId: 'elsewhere' })).toBe('b');
  });

  it('falls back to the first series of the view, and to none when the view has none (ME-40)', () => {
    expect(resolveViewerActiveSeriesId({ viewSeries, savedActiveSeriesId: 'elsewhere' })).toBe('a');
    expect(resolveViewerActiveSeriesId({ viewSeries: [], savedActiveSeriesId: 'elsewhere', requestedSeriesId: 'elsewhere' })).toBeUndefined();
  });
});

describe('buildGroupAggregates', () => {
  const uatDomains: MapSeriesDomainCache = new Map([['s', { type: 'uat' }]]);

  it('adds the members with a value, counts them, and keeps a group with no total', () => {
    const series = execution('s', { groupWorkspaceId: 'ws' });
    const aggregates = buildGroupAggregates({
      workspace,
      activeSeries: series,
      seriesById: new Map([['s', series]]),
      domainsBySeriesId: uatDomains,
      unfilteredValuesBySeriesId: new Map([['s', new Map([['1', '10'], ['2', undefined], ['3', '5']])]]),
      unitsBySeriesId: new Map([['s', 'RON']]),
      groupValuesBySeriesId: new Map(),
    });
    expect(aggregates.get('g-partial')).toEqual({ value: '15', membersWithValue: 2, memberCount: 3, status: 'partial' });
    expect(aggregates.get('g-none')).toEqual({ value: undefined, membersWithValue: 0, memberCount: 2, status: 'empty' });
  });

  it('never adds a percentage series', () => {
    const series: MapSupportedSeries = { ...createDefaultAdvancedMapAnalyticsSeries('ins-series'), id: 's', unit: '%' };
    const aggregates = buildGroupAggregates({
      workspace,
      activeSeries: series,
      seriesById: new Map([['s', series]]),
      domainsBySeriesId: uatDomains,
      unfilteredValuesBySeriesId: new Map([['s', new Map([['1', '10'], ['3', '5']])]]),
      unitsBySeriesId: new Map(),
      groupValuesBySeriesId: new Map(),
    });
    expect(aggregates.get('g-partial')).toEqual({ value: undefined, membersWithValue: 2, memberCount: 3, status: 'not_additive' });
  });

  it('never adds a calculation in %, as the editor does not (Astra 2)', () => {
    const calculation = { ...createDefaultAdvancedMapAnalyticsSeries('aggregated-series-calculation'), id: 's', unit: '' } as MapSupportedSeries;
    const values: MapSeriesVectorCache = new Map([['s', new Map([['1', '10'], ['2', '20']])]]);
    const aggregates = buildGroupAggregates({
      workspace,
      activeSeries: calculation,
      seriesById: new Map([['s', calculation]]),
      domainsBySeriesId: uatDomains,
      unfilteredValuesBySeriesId: values,
      unitsBySeriesId: new Map([['s', '%']]),
      groupValuesBySeriesId: new Map(),
    });
    expect(aggregates.get('g-partial')).toEqual({ value: undefined, membersWithValue: 2, memberCount: 3, status: 'not_additive' });
  });

  it('gives the editor\'s total for a group with a member that has no shape (Bucharest counted, Astra 4 rejected)', () => {
    // The editor adds every member's value, drawn or not: the viewer matches its numbers.
    const series = execution('s', { groupWorkspaceId: 'ws' });
    const values: MapSeriesVectorCache = new Map([['s', new Map([['4', '7'], ['179132', '100']])]]);
    const aggregates = buildGroupAggregates({
      workspace,
      activeSeries: series,
      seriesById: new Map([['s', series]]),
      domainsBySeriesId: uatDomains,
      unfilteredValuesBySeriesId: values,
      unitsBySeriesId: new Map([['s', 'RON']]),
      groupValuesBySeriesId: new Map(),
    });
    const editor = buildActiveMapRenderUnitContext({
      activeSeriesId: 's',
      activeSeries: series,
      activeSeriesUnit: 'RON',
      activeGroupWorkspaceId: 'ws',
      groupWorkspaces: [workspace],
      valuesBySeriesId: values,
      mapValuesBySeriesId: values,
      unfilteredValuesBySeriesId: values,
      domainsBySeriesId: uatDomains,
    })?.renderUnitsById.get('g-none');
    expect(aggregates.get('g-none')).toEqual({ value: '107', membersWithValue: 2, memberCount: 2, status: 'complete' });
    expect(editor).toMatchObject({ value: '107', membersWithValue: 2, memberCount: 2 });
  });

  it('takes a per-inhabitant group value from the server and keeps its reason when it has none', () => {
    const series = execution('s', { groupWorkspaceId: 'ws', normalization: 'per_capita' });
    const serverValue = (groupId: string, value: string | null, unavailableReason?: FinancialMapGroupValue['unavailableReason']): FinancialMapGroupValue => ({
      groupWorkspaceId: 'ws', groupId, sourceSeriesId: 's', memberTerritoryCodes: [], value, unit: 'RON/loc.', missingYears: [],
      ...(unavailableReason ? { unavailableReason } : {}),
    });
    const aggregates = buildGroupAggregates({
      workspace,
      activeSeries: series,
      seriesById: new Map([['s', series]]),
      domainsBySeriesId: uatDomains,
      unfilteredValuesBySeriesId: new Map([['s', new Map([['1', '100'], ['3', '300'], ['4', '7']])]]),
      unitsBySeriesId: new Map(),
      groupValuesBySeriesId: new Map([['s', new Map([
        ['g-partial', serverValue('g-partial', '12.5')],
        ['g-none', serverValue('g-none', null, 'source_unavailable_member')],
      ])]]),
    });
    expect(aggregates.get('g-partial')).toEqual({ value: '12.5', membersWithValue: 2, memberCount: 3, status: 'partial' });
    expect(aggregates.get('g-none')).toEqual({
      value: undefined, membersWithValue: 1, memberCount: 2, status: 'empty', unavailableReason: 'source_unavailable_member',
    });
  });

  it('reads a grouped series from its own values and counts its members from the unfiltered source', () => {
    const source = execution('src');
    const series = grouped('s', 'src', 'ws');
    const unfiltered: MapSeriesVectorCache = new Map([
      ['src', new Map([['1', '10'], ['3', '5']])],
      ['s', new Map([['g-partial', '15']])],
    ]);
    const aggregates = buildGroupAggregates({
      workspace,
      activeSeries: series,
      seriesById: new Map([['src', source], ['s', series]]),
      domainsBySeriesId: new Map([['src', { type: 'uat' }], ['s', { type: 'group', groupWorkspaceId: 'ws' }]]),
      unfilteredValuesBySeriesId: unfiltered,
      unitsBySeriesId: new Map(),
      groupValuesBySeriesId: new Map(),
    });
    expect(aggregates.get('g-partial')).toEqual({ value: '15', membersWithValue: 2, memberCount: 3, status: 'partial' });
    expect(aggregates.get('g-none')).toEqual({ value: undefined, membersWithValue: 0, memberCount: 2, status: 'empty' });
  });

  it('shows a grouped value whose members have no value, as the editor does', () => {
    const source = execution('src');
    const series = grouped('s', 'src', 'ws');
    const aggregates = buildGroupAggregates({
      workspace,
      activeSeries: series,
      seriesById: new Map([['src', source], ['s', series]]),
      domainsBySeriesId: new Map([['src', { type: 'uat' }], ['s', { type: 'group', groupWorkspaceId: 'ws' }]]),
      unfilteredValuesBySeriesId: new Map([['src', new Map([['1', '10']])], ['s', new Map([['g-none', '4']])]]),
      unitsBySeriesId: new Map(),
      groupValuesBySeriesId: new Map(),
    });
    expect(aggregates.get('g-none')).toEqual({ value: '4', membersWithValue: 0, memberCount: 2, status: 'partial' });
  });

  it('shows a grouped value without counts when its source values are unknown, as the editor does', () => {
    const source = execution('src');
    const series = grouped('s', 'src', 'ws');
    const aggregates = buildGroupAggregates({
      workspace,
      activeSeries: series,
      seriesById: new Map([['src', source], ['s', series]]),
      domainsBySeriesId: new Map([['src', { type: 'uat' }], ['s', { type: 'group', groupWorkspaceId: 'ws' }]]),
      unfilteredValuesBySeriesId: new Map([['s', new Map([['g-partial', '15']])]]),
      unitsBySeriesId: new Map(),
      groupValuesBySeriesId: new Map(),
    });
    const partial = aggregates.get('g-partial');
    expect(partial).toEqual({ value: '15', status: 'complete' });
    expect(partial?.membersWithValue).toBeUndefined();
    expect(partial?.memberCount).toBeUndefined();
    expect(aggregates.get('g-none')).toEqual({ value: undefined, status: 'empty' });
  });

  it('reads a calculation over groups from its group values, without counting members it never read', () => {
    const series = execution('calc');
    const aggregates = buildGroupAggregates({
      workspace,
      activeSeries: series,
      seriesById: new Map([['calc', series]]),
      domainsBySeriesId: new Map([['calc', { type: 'group', groupWorkspaceId: 'ws' }]]),
      unfilteredValuesBySeriesId: new Map([['calc', new Map([['g-partial', '20']])]]),
      unitsBySeriesId: new Map(),
      groupValuesBySeriesId: new Map(),
    });
    expect(aggregates.get('g-partial')).toEqual({ value: '20', status: 'complete' });
    expect(aggregates.get('g-partial')?.memberCount).toBeUndefined();
    expect(aggregates.get('g-none')).toEqual({ value: undefined, status: 'empty' });
  });

  it('gives no aggregates without an active series', () => {
    expect(buildGroupAggregates({
      workspace,
      activeSeries: undefined,
      seriesById: new Map(),
      domainsBySeriesId: new Map(),
      unfilteredValuesBySeriesId: new Map(),
      unitsBySeriesId: new Map(),
      groupValuesBySeriesId: new Map(),
    }).size).toBe(0);
  });
});
