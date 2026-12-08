import { describe, expect, it } from 'vitest';
import { renderHook } from '@testing-library/react';
import { decodePublicMapPayload } from '@/features/advanced-map-analytics/api/advanced-map-analytics-api';
import publicRead from '@/features/map-viewer/model/__fixtures__/public-read-test-map.json';
import { selectChoosableSeries } from '@/features/map-viewer/model/map-viewer-model';
import type { FinancialMapGroupValuesBySeriesId } from '@/lib/map-series/financial-groups';
import type { MapSeriesDomainCache, MapSeriesVectorCache } from '@/lib/map-series/interfaces';
import {
  AdvancedMapAnalyticsUrlStateSchema,
  createDefaultAnalysisReportSettings,
  type AdvancedMapAnalyticsBinsPreset,
  type MapSupportedSeries,
} from '@/schemas/advanced-map-analytics';
import {
  buildEditorClassBand,
  editorReportSeriesOf,
  parseEditorAnalysisReader,
  useMapAnalysisEditorInput,
  withEditorAnalysisReader,
  withoutReaderKeysForNewDefaults,
  type MapAnalysisEditorSources,
} from './map-analysis-editor-input';

/**
 * The TEST map's state (Cheltuieli per UAT, Populație, and Cheltuieli grouped by metropolitan area in the active set
 * „Zone metropolitane (TEST)"), plus a per-inhabitant copy of Cheltuieli; values made up here.
 */
const decoded = decodePublicMapPayload(structuredClone(publicRead.data)).lastSnapshot.config;
const expenses = decoded.series.find((series) => series.id === 'expenses') as Extract<MapSupportedSeries, { type: 'line-items-aggregated-yearly' }>;
const perInhabitant: MapSupportedSeries = {
  ...structuredClone(expenses),
  id: 'expenses-pc',
  label: 'Cheltuieli pe locuitor',
  filter: { ...structuredClone(expenses.filter), normalization: 'per_capita' },
};
const mapState = AdvancedMapAnalyticsUrlStateSchema.parse({ ...decoded, series: [...decoded.series, perInhabitant] });
const workspace = mapState.groupWorkspaces.find((entry) => entry.id === 'ws-test-metro')!;
const metro = workspace.groups.find((group) => group.id === 'g-tm')!;
const cluj = workspace.groups.find((group) => group.id === 'g-cj')!;

const PLACES = Array.from({ length: 12 }, (_, index) => String(2001 + index));

function sourcesOf(overrides: Partial<MapAnalysisEditorSources> = {}): MapAnalysisEditorSources {
  const unfilteredValuesBySeriesId: MapSeriesVectorCache = new Map([
    [
      'expenses',
      new Map([
        ...PLACES.map((key, index) => [key, String(100 + index)] as const),
        [metro.memberSirutaCodes[0]!, '500'],
        [metro.memberSirutaCodes[1]!, '300'],
      ]),
    ],
    ['population-2021', new Map(PLACES.map((key, index) => [key, String(1000 + index)] as const))],
    ['expenses-metro', new Map([['g-tm', '800']])],
    [
      'expenses-pc',
      new Map([...PLACES.map((key) => [key, '7'] as const), [metro.memberSirutaCodes[0]!, '9'], [cluj.memberSirutaCodes[0]!, '4']]),
    ],
  ]);
  const domainsBySeriesId: MapSeriesDomainCache = new Map([
    ['expenses', { type: 'uat' }],
    ['population-2021', { type: 'uat' }],
    ['expenses-metro', { type: 'group', groupWorkspaceId: 'ws-test-metro' }],
    ['expenses-pc', { type: 'uat' }],
  ] as const);
  return {
    choosableSeries: selectChoosableSeries(mapState.series, mapState.activeGroupWorkspaceId),
    allSeries: mapState.series,
    activeSeriesId: 'expenses',
    unfilteredValuesBySeriesId,
    domainsBySeriesId,
    unitsBySeriesId: new Map([
      ['expenses', 'RON'],
      ['population-2021', 'loc.'],
      ['expenses-metro', 'RON'],
      ['expenses-pc', 'RON/loc.'],
    ]),
    activeGroupWorkspace: workspace,
    uatMetadataBySirutaCode: new Map([['2001', { uatName: 'Localitatea 1', countyName: 'Cluj' }]]),
    mapViewType: 'UAT',
    hasValueFilters: false,
    classBand: { binsCanApply: false, activeBinsPreset: undefined, colorRangeMin: '100', colorRangeMax: '500', hasValues: true, coloursGroups: false },
    ...overrides,
  };
}

describe('the editor’s Analysis input', () => {
  it('offers the series readers get, with the editor’s unit overrides', () => {
    const sources = sourcesOf({ displayUnitOverridesBySeriesId: new Map([['expenses', 'mii lei']]) });
    const { result } = renderHook(() => useMapAnalysisEditorInput(sources, undefined, undefined));
    expect(result.current.series.map(({ id, unit, domain }) => ({ id, unit, domain }))).toEqual([
      { id: 'expenses', unit: 'mii lei', domain: 'uat' },
      { id: 'population-2021', unit: 'loc.', domain: 'uat' },
      { id: 'expenses-metro', unit: 'RON', domain: 'group' },
      { id: 'expenses-pc', unit: 'RON/loc.', domain: 'uat' },
    ]);
  });

  it('describes the series before value filters, and keeps each vector while its values stay the same', () => {
    const sources = sourcesOf();
    const { result, rerender } = renderHook(({ current }) => useMapAnalysisEditorInput(current, undefined, undefined), {
      initialProps: { current: sources },
    });
    const first = result.current.vectors.get('expenses');
    expect(first?.values.length).toBe(14);
    // The draft re-parses the map on every edit: new series objects. While the values objects stay the same (a render
    // that is not an edit), so does each vector.
    const reparsed = AdvancedMapAnalyticsUrlStateSchema.parse(structuredClone(mapState));
    rerender({
      current: { ...sources, allSeries: reparsed.series, choosableSeries: selectChoosableSeries(reparsed.series, reparsed.activeGroupWorkspaceId) },
    });
    expect(result.current.vectors.get('expenses')).toBe(first);
  });

  it('keeps the whole input while nothing it reads changes', () => {
    const sources = sourcesOf();
    const { result, rerender } = renderHook(({ current }) => useMapAnalysisEditorInput(current, undefined, undefined), {
      initialProps: { current: sources },
    });
    const first = result.current;
    rerender({ current: { ...sources } });
    expect(result.current).toBe(first);
  });

  it('builds the group rows for the analysed series, adding up what adds up', () => {
    const { result } = renderHook(() => useMapAnalysisEditorInput(sourcesOf(), undefined, undefined));
    const row = result.current.groups?.rows.find((entry) => entry.id === 'g-tm');
    expect(row).toMatchObject({ value: 800, status: 'partial', membersWithValue: 2, memberCount: metro.memberSirutaCodes.length });
  });

  it('gives a per-inhabitant series the server’s group values, and no total when it has none', () => {
    const groupValuesBySeriesId: FinancialMapGroupValuesBySeriesId = new Map([
      [
        'expenses-pc',
        new Map([
          [
            'g-tm',
            { memberTerritoryCodes: [], groupWorkspaceId: 'ws-test-metro', groupId: 'g-tm', sourceSeriesId: 'expenses-pc', value: '8.5', unit: 'RON/loc.', missingYears: [] },
          ],
        ]),
      ],
    ]);
    const served = renderHook(() =>
      useMapAnalysisEditorInput(sourcesOf({ activeSeriesId: 'expenses-pc', groupValuesBySeriesId }), 'expenses-pc', undefined)
    );
    expect(served.result.current.groups?.rows.find((entry) => entry.id === 'g-tm')).toMatchObject({ value: 8.5 });

    // Analysed while the map shows another series: the server sent nothing for it, and per-inhabitant values never add up.
    const unserved = renderHook(() => useMapAnalysisEditorInput(sourcesOf(), 'expenses-pc', undefined));
    const rows = unserved.result.current.groups?.rows ?? [];
    expect(rows.every((entry) => entry.status === 'not_additive' && entry.value === undefined)).toBe(true);
    // The members still show, from the series itself.
    expect(rows.find((entry) => entry.id === 'g-cj')?.members[0]).toEqual({ key: cluj.memberSirutaCodes[0], value: 4 });
  });

  it('draws the map’s colours only under the series the map shows', () => {
    const active = renderHook(() => useMapAnalysisEditorInput(sourcesOf(), undefined, undefined));
    expect(active.result.current.classBand.kind).toBe('ramp');
    const other = renderHook(() => useMapAnalysisEditorInput(sourcesOf(), 'population-2021', undefined));
    expect(other.result.current.classBand).toEqual({ kind: 'none' });
  });

  it('opens on the author’s default when the reader chose none', () => {
    const { result } = renderHook(() => useMapAnalysisEditorInput(sourcesOf(), undefined, 'population-2021'));
    // The band follows the series analysed: Populație is not the map's.
    expect(result.current.classBand).toEqual({ kind: 'none' });
  });

  it('names the source of the series analysed and says when the map has filters', () => {
    const { result } = renderHook(() =>
      useMapAnalysisEditorInput(sourcesOf({ hasValueFilters: true, mapViewType: 'County' }), 'population-2021', undefined)
    );
    expect(result.current.sourceLabel).toBe('Source: Population · Transparenta.eu');
    expect(result.current.hasValueFilters).toBe(true);
    expect(result.current.placeKind).toBe('county');
  });
});

// The datapath audit of 8 Dec (Important 1 and 2).
describe('the editor’s Analysis input after the datapath audit', () => {
  it('reads a grouped series’ members from its source when the map does not offer that source (ruling 5)', () => {
    const sources = sourcesOf({
      choosableSeries: selectChoosableSeries(mapState.series, mapState.activeGroupWorkspaceId).filter((series) => series.id !== 'expenses'),
      activeSeriesId: 'expenses-metro',
    });
    const { result } = renderHook(() => useMapAnalysisEditorInput(sources, 'expenses-metro', undefined));
    const member = result.current.groups?.member;
    expect(member).toMatchObject({ id: 'expenses', label: 'Cheltuieli', unit: 'RON', domain: 'uat' });
    expect(member?.vector.keys).toHaveLength(14);
    const row = result.current.groups?.rows.find((entry) => entry.id === 'g-tm');
    expect(row?.members.filter((entry) => entry.value !== undefined)).toEqual([
      { key: metro.memberSirutaCodes[0], value: 500 },
      { key: metro.memberSirutaCodes[1], value: 300 },
    ]);
  });

  it('gives the colour band only when the map colours the values analysed, at their level (ruling 6)', () => {
    const band = (coloursGroups: boolean, activeSeriesId: string) =>
      renderHook(() =>
        useMapAnalysisEditorInput(sourcesOf({ activeSeriesId, classBand: { ...sourcesOf().classBand, coloursGroups } }), activeSeriesId, undefined)
      ).result.current.classBand;
    // The map colours each UAT by its own value.
    expect(band(false, 'expenses').kind).toBe('ramp');
    // The map colours each group by its total: no colour is a UAT's own.
    expect(band(true, 'expenses')).toEqual({ kind: 'none' });
    // The grouped series, coloured by group as analysed.
    expect(band(true, 'expenses-metro').kind).toBe('ramp');
  });
});

describe('editorReportSeriesOf', () => {
  it('takes a grouped series’ domain from its type when the data has not said', () => {
    const series = editorReportSeriesOf({
      choosableSeries: mapState.series,
      allSeries: mapState.series,
      displayUnitsBySeriesId: new Map(),
      domainsBySeriesId: new Map(),
    });
    expect(series.find((entry) => entry.id === 'expenses-metro')?.domain).toBe('group');
  });

  it('gives a group series the set its groups are of, so Relations pairs only within one set (Astra r1 10)', () => {
    const fromData = editorReportSeriesOf({
      choosableSeries: mapState.series,
      allSeries: mapState.series,
      displayUnitsBySeriesId: new Map(),
      domainsBySeriesId: new Map([['expenses-metro', { type: 'group', groupWorkspaceId: 'ws-from-data' }]]),
    });
    expect(fromData.find((entry) => entry.id === 'expenses-metro')?.groupWorkspaceId).toBe('ws-from-data');
    expect(fromData.find((entry) => entry.id === 'expenses')?.groupWorkspaceId).toBeUndefined();
    // Before the data says, the grouped series' own set.
    const fromSeries = editorReportSeriesOf({ choosableSeries: mapState.series, allSeries: mapState.series, displayUnitsBySeriesId: new Map(), domainsBySeriesId: new Map() });
    expect(fromSeries.find((entry) => entry.id === 'expenses-metro')?.groupWorkspaceId).toBe('ws-test-metro');
  });
});

describe('buildEditorClassBand', () => {
  const preset = (config: Record<string, unknown>) => ({ config }) as unknown as Pick<AdvancedMapAnalyticsBinsPreset, 'config'>;

  it('gives the preset’s classes, without the disabled ones', () => {
    const band = buildEditorClassBand({
      binsCanApply: true,
      activeBinsPreset: preset({
        bins: [
          { id: 'a', min: 0, max: 10, color: '#111111', label: 'A' },
          { id: 'b', min: 10, max: null, color: '#222222', label: 'B', disabled: true },
        ],
      }),
      colorRangeMin: '0',
      colorRangeMax: '0',
      hasValues: true,
    });
    expect(band).toEqual({ kind: 'classes', classes: [{ id: 'a', min: 0, max: 10, color: '#111111', label: 'A' }] });
  });

  it('gives the fill’s range with the preset’s gradient, or the heat ramp', () => {
    const continuous = buildEditorClassBand({
      binsCanApply: false,
      activeBinsPreset: preset({ intervalMode: 'continuous', gradient: { startColor: '#000000', endColor: '#ffffff' } }),
      colorRangeMin: '5',
      colorRangeMax: '95',
      hasValues: true,
    });
    expect(continuous).toEqual({ kind: 'ramp', min: 5, max: 95, colors: ['#000000', '#ffffff'] });
    const heat = buildEditorClassBand({ binsCanApply: false, activeBinsPreset: undefined, colorRangeMin: '5', colorRangeMax: '95', hasValues: true });
    expect(heat).toMatchObject({ kind: 'ramp', min: 5, max: 95 });
    expect(heat.kind === 'ramp' && heat.colors.length).toBe(11);
  });

  it('gives no band without values or without a range', () => {
    const base = { binsCanApply: false, activeBinsPreset: undefined, colorRangeMin: '5', colorRangeMax: '95' } as const;
    expect(buildEditorClassBand({ ...base, hasValues: false })).toEqual({ kind: 'none' });
    expect(buildEditorClassBand({ ...base, colorRangeMax: '5', hasValues: true })).toEqual({ kind: 'none' });
  });
});

describe('the reader’s choices in the editor’s address', () => {
  it('reads the four keys, a bad value as the default, never failing', () => {
    expect(parseEditorAnalysisReader({ aSeries: 'expenses', aVs: 2021, aScale: 'log', aK: 2.5 })).toEqual({
      seriesId: 'expenses',
      versusId: '2021',
      scale: 'log',
      k: 2.5,
    });
    expect(parseEditorAnalysisReader({ aSeries: '', aScale: 'cubic', aK: 2.3 })).toEqual({
      seriesId: undefined,
      versusId: undefined,
      scale: undefined,
      k: undefined,
    });
    expect(parseEditorAnalysisReader({ aK: { nested: true }, aSeries: ['x'] })).toMatchObject({ seriesId: undefined, k: undefined });
  });

  it('writes only its own keys, every other key kept', () => {
    const next = withEditorAnalysisReader({ other: 'kept', aScale: 'lin' }, { versusId: 'population-2021' }, { authorK: 3 });
    expect(next).toMatchObject({ other: 'kept', aVs: 'population-2021', aScale: 'lin' });
  });

  it('drops the scale chosen for the last series when the series changes', () => {
    const next = withEditorAnalysisReader({ aSeries: 'expenses', aScale: 'log' }, { seriesId: 'expenses-pc' }, { authorK: 3 });
    expect(next).toMatchObject({ aSeries: 'expenses-pc', aScale: undefined });
  });

  it('removes k when the reader chooses the author’s again', () => {
    expect(withEditorAnalysisReader({}, { k: 2 }, { authorK: 3 })).toMatchObject({ aK: 2 });
    expect(withEditorAnalysisReader({ aK: 2 }, { k: 3 }, { authorK: 3 })).toMatchObject({ aK: undefined });
    expect(withEditorAnalysisReader({ aK: 2 }, { k: 1.5 }, { authorK: 1.5 })).toMatchObject({ aK: undefined });
  });
});

describe('withoutReaderKeysForNewDefaults', () => {
  const before = createDefaultAnalysisReportSettings();
  const search = { aSeries: 's1', aScale: 'log', aVs: 's2', aK: 1.5, other: 'kept' };

  it('drops the series and its scale for a new default series', () => {
    expect(withoutReaderKeysForNewDefaults(search, before, { ...before, defaultSeriesId: 's3' })).toEqual({
      ...search,
      aSeries: undefined,
      aScale: undefined,
    });
  });

  it('drops „față de” for a new default one, and k for a new rule', () => {
    expect(withoutReaderKeysForNewDefaults(search, before, { ...before, defaultVersusId: 's4' })).toEqual({ ...search, aVs: undefined });
    expect(withoutReaderKeysForNewDefaults(search, before, { ...before, unusualK: 2 })).toEqual({ ...search, aK: undefined });
  });

  it('changes nothing for a section switch, or when the reader chose nothing', () => {
    expect(withoutReaderKeysForNewDefaults(search, before, { ...before, sections: { ...before.sections, groups: false } })).toBeUndefined();
    expect(withoutReaderKeysForNewDefaults({ other: 'kept' }, before, { ...before, unusualK: 2 })).toBeUndefined();
  });
});
