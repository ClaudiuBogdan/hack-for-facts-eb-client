import { beforeEach, describe, expect, it, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { decodePublicMapPayload } from '@/features/advanced-map-analytics/api/advanced-map-analytics-api';
import {
  AdvancedMapAnalyticsUrlStateSchema,
  createDefaultAdvancedMapAnalyticsSeries,
  createDefaultAdvancedMapAnalyticsValueFilterRule,
  type AdvancedMapAnalyticsUrlState,
} from '@/schemas/advanced-map-analytics';
import { AdvancedMapAnalyticsApiError } from '@/features/advanced-map-analytics/api/advanced-map-analytics-transport';
import publicRead from './__fixtures__/public-read-test-map.json';
import { mapViewerSettingsSearch } from '../components/map-viewer-settings-search';
import { parseMapViewerOptions } from './map-viewer-options';
import type { MapViewerOverrides, MapViewerSource } from './map-viewer-model';
import { canServerRenderTableRows, useMapViewerData } from './use-map-viewer-data';
import { selectionScopeKey } from '../map/map-viewer-layers';
import { settleMapViewerPageSelection } from '../page/map-viewer-page-search';

const optionalUser = vi.hoisted(() => vi.fn<() => { id: string } | null>());
const fetchPayload = vi.hoisted(() => vi.fn());
const fetchGrouped = vi.hoisted(() => vi.fn());
const fetchPopulation = vi.hoisted(() => vi.fn());
const fetchPublicDataset = vi.hoisted(() => vi.fn());
const fetchOwnerDataset = vi.hoisted(() => vi.fn());
const geometry = vi.hoisted(() => ({
  data: { type: 'FeatureCollection', features: [] },
  isLoading: false,
  isFetching: false,
  error: null,
}));

vi.mock('@/features/advanced-map-analytics/api/advanced-map-analytics-transport', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/advanced-map-analytics/api/advanced-map-analytics-transport')>()),
  fetchPublicMapPayload: fetchPayload,
}));
vi.mock('@/features/advanced-map-analytics/analytics-map-warmup', () => ({ warmAdvancedAnalyticsMapResources: vi.fn() }));
vi.mock('@/lib/auth', () => ({ useOptionalUser: optionalUser, hasAuthSession: () => false }));
vi.mock('@/lib/api/map-series', () => ({ fetchGroupedSeriesData: fetchGrouped }));
vi.mock('@/lib/api/map-population', () => ({ fetchMapPopulation: fetchPopulation }));
vi.mock('@/features/advanced-map-datasets/api/advanced-map-datasets-api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/advanced-map-datasets/api/advanced-map-datasets-api')>()),
  getPublicAdvancedMapDataset: fetchPublicDataset,
  getAdvancedMapDataset: fetchOwnerDataset,
}));
vi.mock('@/hooks/useGeoJson', () => ({
  useGeoJsonData: () => geometry,
  geoJsonQueryOptions: (mapViewType: string) => ({ queryKey: ['geoJsonData', mapViewType] }),
}));

type RecordedState = Record<string, unknown> & { series: Array<Record<string, unknown>> };

/** The recorded public read of the TEST map, with its saved state changed by `edit`. */
function recordedRead(edit?: (state: RecordedState) => void): unknown {
  const data = structuredClone(publicRead.data) as unknown as { snapshot: { state: RecordedState } };
  edit?.(data.snapshot.state);
  return data;
}

function seriesById(state: RecordedState, id: string): Record<string, unknown> {
  const entry = state.series.find((series) => series.id === id);
  if (!entry) throw new Error(`Missing series ${id}`);
  return entry;
}

/** One class for every value from zero up, so a classified key is one that has a value. */
function discretePreset(state: RecordedState): void {
  const presets = state.binsPresets as Array<{ config: Record<string, unknown> }>;
  presets[0]!.config.intervalMode = 'discrete';
  presets[0]!.config.bins = [{ id: 'all', min: 0, max: null, label: 'all', color: '#d7301f' }];
}

const emptyGroupedResponse = {
  manifest: { generated_at: '2026-12-06T00:00:00.000Z', format: 'wide_matrix_v1', granularity: 'UAT', series: [] },
  payload: { mime: 'text/csv', compression: 'none', data: 'siruta_code' },
  warnings: [],
};

const defaultOptions = parseMapViewerOptions({});

function renderViewer(source: MapViewerSource, options = defaultOptions) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  function Wrapper({ children }: Readonly<{ children: ReactNode }>) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  }
  return renderHook(() => useMapViewerData(source, options), { wrapper: Wrapper });
}

beforeEach(() => {
  optionalUser.mockReset().mockReturnValue(null);
  fetchPayload.mockReset();
  fetchGrouped.mockReset().mockResolvedValue(emptyGroupedResponse);
  fetchPopulation.mockReset().mockResolvedValue([]);
  fetchPublicDataset.mockReset();
  fetchOwnerDataset.mockReset().mockResolvedValue({ rows: [] });
});

describe('useMapViewerData with a public map', () => {
  it('keeps a shared UAT selected when a signed-in session resolves after public values arrive', async () => {
    fetchPayload.mockResolvedValue(recordedRead((state) => {
      delete state.activeGroupWorkspaceId;
      state.series = [{
        id: 'uploaded', type: 'uploaded-map-dataset', enabled: true, label: 'Value', unit: 'RON',
        datasetPublicId: '00000000-0000-4000-8000-0000000000aa', config: {},
      }];
      state.activeSeriesId = 'uploaded';
    }));
    fetchPublicDataset.mockResolvedValue({ rows: [] });
    const { result, rerender } = renderViewer({ kind: 'public', publicId: 'nIotqdQU-XYZ' });
    await waitFor(() => expect(result.current.status).toBe('ready'));
    const previous = { key: selectionScopeKey(result.current), ready: true, seenReady: true, selection: 'uat:41738' };

    optionalUser.mockReturnValue({ id: 'reader' });
    rerender();

    const next = { key: selectionScopeKey(result.current), ready: result.current.status === 'ready', selection: previous.selection };
    expect(settleMapViewerPageSelection(previous, next).drop).toBe(false);
    expect(result.current.status).toBe('ready');
    expect(fetchGrouped).toHaveBeenCalledTimes(1);
  });

  it('keeps a request containing an owner dataset separate across accounts even on the public viewer', async () => {
    fetchPayload.mockResolvedValue(recordedRead((state) => {
      state.series.push({
        id: 'private', type: 'uploaded-map-dataset', enabled: true, label: 'Private', unit: 'RON',
        datasetId: '00000000-0000-4000-8000-0000000000cc', config: {},
      });
    }));
    optionalUser.mockReturnValue({ id: 'first' });
    const { result, rerender } = renderViewer({ kind: 'public', publicId: '73dyMJXG1FLg' });
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(fetchGrouped).toHaveBeenCalledTimes(1);

    optionalUser.mockReturnValue({ id: 'second' });
    rerender();
    expect(result.current.status).toBe('loading');
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(fetchGrouped).toHaveBeenCalledTimes(2);
  });

  it('is loading until the map and its first values arrive', () => {
    fetchPayload.mockReturnValue(new Promise(() => {}));
    const { result } = renderViewer({ kind: 'public', publicId: '73dyMJXG1FLg' });
    expect(result.current.status).toBe('loading');
  });

  it('names the map by its title, not by its last version’s name: a rename in the hub reaches the public map (I1)', async () => {
    fetchPayload.mockResolvedValue(recordedRead((state) => {
      state.mapName = 'The name before the rename';
    }));
    const { result } = renderViewer({ kind: 'public', publicId: '73dyMJXG1FLg' });

    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current.title).toBe('TEST public map viewer 2026-12-06');
  });

  it('reads the server’s „Untitled map” as no title and names the map by its saved name', async () => {
    const read = recordedRead((state) => {
      state.mapName = 'The saved name';
    }) as { title: string };
    read.title = 'Untitled map';
    fetchPayload.mockResolvedValue(read);
    const { result } = renderViewer({ kind: 'public', publicId: '73dyMJXG1FLg' });

    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current.title).toBe('The saved name');
  });

  it('keeps the saved group set and the saved active series when that series is in the set', async () => {
    fetchPayload.mockResolvedValue(recordedRead((state) => {
      state.activeSeriesId = 'expenses-metro';
    }));
    const { result } = renderViewer({ kind: 'public', publicId: '73dyMJXG1FLg' });

    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current.activeGroupWorkspace?.id).toBe('ws-test-metro');
    expect(result.current.activeSeriesId).toBe('expenses-metro');
    // The reader may choose the set's series and those of no set (the settings' list); the default stays the set's.
    expect(result.current.series.map((series) => series.id)).toEqual(['expenses', 'population-2021', 'expenses-metro']);
    expect(result.current.title).toBe('TEST public map viewer 2026-12-06');
    expect(result.current.description).toBe(publicRead.data.description);
    // The saved bundle is used as it is: no live request for the map's values.
    expect(fetchGrouped).not.toHaveBeenCalled();

    const aggregates = result.current.groupAggregates;
    expect([...aggregates.keys()]).toEqual(['g-tm', 'g-cj', 'g-ct', 'g-is']);
    expect(aggregates.get('g-tm')).toEqual({ value: '3451667295.11', membersWithValue: 5, memberCount: 5, status: 'complete' });
    expect(aggregates.get('g-cj')).toEqual({ value: '2663595516.59', membersWithValue: 4, memberCount: 4, status: 'complete' });
    expect(result.current.warnings).toEqual(expect.arrayContaining([expect.objectContaining({ type: 'BUDGET_MAP_COVERAGE' })]));
    expect(result.current.notesBySiruta.size).toBe(0);
    expect(result.current.bins.activeBinsPreset?.id).toBe('expenses-bins');
  });

  it('gives the table every view series\' values from the saved bundle, without a live request', async () => {
    fetchPayload.mockResolvedValue(recordedRead((state) => {
      seriesById(state, 'expenses').groupWorkspaceId = 'ws-test-metro';
      state.activeSeriesId = 'expenses';
    }));
    const { result } = renderViewer({ kind: 'public', publicId: '73dyMJXG1FLg' });

    await waitFor(() => expect(result.current.status).toBe('ready'));
    const { tableData } = result.current;
    expect(fetchGrouped).not.toHaveBeenCalled();
    expect(tableData.valuesBySeriesId.get('expenses')?.get('100004')).toBe('45939312.06');
    expect(tableData.unfilteredValuesBySeriesId.get('expenses')?.get('100004')).toBe('45939312.06');
    expect(tableData.valuesBySeriesId.get('expenses-metro')?.get('g-tm')).toBe('3451667295.11');
    expect(tableData.domainsBySeriesId.get('expenses-metro')).toEqual({ type: 'group', groupWorkspaceId: 'ws-test-metro' });
    expect(tableData.groupValuesBySeriesId).toBeInstanceOf(Map);
    // The same caches as the active series' values: one series-data call, not two.
    expect(result.current.unfilteredValuesBySiruta).toBe(tableData.unfilteredValuesBySeriesId.get('expenses'));
  });

  it('shows the saved active series of a map with no group set', async () => {
    fetchPayload.mockResolvedValue(recordedRead((state) => {
      delete state.activeGroupWorkspaceId;
    }));
    const { result } = renderViewer({ kind: 'public', publicId: '73dyMJXG1FLg' });

    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current.activeGroupWorkspace).toBeUndefined();
    expect(result.current.activeSeriesId).toBe('expenses');
    expect(result.current.series.map((series) => series.id)).toEqual(['expenses', 'population-2021']);
    expect(result.current.valuesBySiruta.get('100004')).toBe('45939312.06');
    expect(result.current.groupAggregates.size).toBe(0);
  });

  it('resolves the recorded map, whose saved series is outside its group set, to the set\'s own series as the editor does', async () => {
    fetchPayload.mockResolvedValue(recordedRead());
    const { result } = renderViewer({ kind: 'public', publicId: '73dyMJXG1FLg' });

    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current.activeGroupWorkspace?.id).toBe('ws-test-metro');
    expect(result.current.activeSeriesId).toBe('expenses-metro');
  });

  it.each([
    ['a UAT series added up per group', 'expenses'],
    ['the recorded grouped series', 'expenses-metro'],
  ])('marks a group a saved value filter removes as filtered, keeps its total, and gives it no colour, as the editor does: %s', async (_name, activeSeriesId) => {
    const rule = createDefaultAdvancedMapAnalyticsValueFilterRule();
    rule.operator = 'lt';
    rule.value = 3_000_000_000;
    fetchPayload.mockResolvedValue(recordedRead((state) => {
      seriesById(state, 'expenses').groupWorkspaceId = 'ws-test-metro';
      state.activeSeriesId = activeSeriesId;
      state.valueFilters = { rules: [rule] };
      discretePreset(state);
    }));
    const { result } = renderViewer({ kind: 'public', publicId: '73dyMJXG1FLg' });

    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current.activeSeriesId).toBe(activeSeriesId);
    // The filter removes the whole Timișoara group (3.45 bn) from the map's values…
    expect(result.current.valuesBySiruta.get('155243')).toBeUndefined();
    expect(result.current.valuesBySiruta.get('54975')).toBe(activeSeriesId === 'expenses' ? '2347672937.67' : '2663595516.59');
    // …so the group keeps its unfiltered total and counts, says it is filtered, and gets only the no-data colour.
    expect([...result.current.groupAggregates.keys()]).toEqual(['g-tm', 'g-cj', 'g-ct', 'g-is']);
    expect(result.current.groupAggregates.get('g-tm')).toEqual({
      value: '3451667295.11', membersWithValue: 5, memberCount: 5, status: 'complete', filtered: true,
    });
    expect(result.current.groupAggregates.get('g-cj')).toEqual({ value: '2663595516.59', membersWithValue: 4, memberCount: 4, status: 'complete' });
    expect(result.current.bins.binsClassification.groupsBySiruta.get('g-tm')?.isNoData).toBe(true);
    expect(result.current.bins.binsClassification.groupsBySiruta.get('g-cj')).toMatchObject({ groupId: 'all', isNoData: false });
  });

  it('gives the active series\' values before value filters, the ones the group counts are made from', async () => {
    const rule = createDefaultAdvancedMapAnalyticsValueFilterRule();
    rule.operator = 'lt';
    rule.value = 3_000_000_000;
    fetchPayload.mockResolvedValue(recordedRead((state) => {
      seriesById(state, 'expenses').groupWorkspaceId = 'ws-test-metro';
      state.activeSeriesId = 'expenses';
      state.valueFilters = { rules: [rule] };
    }));
    const { result } = renderViewer({ kind: 'public', publicId: '73dyMJXG1FLg' });

    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current.valuesBySiruta.get('155243')).toBeUndefined();
    expect(result.current.unfilteredValuesBySiruta.get('155243')).toBeDefined();
    const group = result.current.activeGroupWorkspace?.groups.find((entry) => entry.id === 'g-tm');
    const withValue = group?.memberSirutaCodes.filter((code) => result.current.unfilteredValuesBySiruta.get(code) !== undefined).length;
    expect(withValue).toBe(result.current.groupAggregates.get('g-tm')?.membersWithValue);
  });

  it.each([
    ['expenses', 'uat'],
    ['expenses-metro', 'group'],
  ] as const)('says whether the active series is computed per UAT or per group, as the editor decides: %s', async (activeSeriesId, domain) => {
    fetchPayload.mockResolvedValue(recordedRead((state) => {
      seriesById(state, 'expenses').groupWorkspaceId = 'ws-test-metro';
      state.activeSeriesId = activeSeriesId;
    }));
    const { result } = renderViewer({ kind: 'public', publicId: '73dyMJXG1FLg' });

    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current.activeGroupWorkspace?.id).toBe('ws-test-metro');
    expect(result.current.activeSeriesId).toBe(activeSeriesId);
    expect(result.current.activeSeriesDomain).toBe(domain);
  });

  it('has no active series domain without an active series', async () => {
    fetchPayload.mockResolvedValue(recordedRead((state) => {
      seriesById(state, 'expenses-metro').enabled = false;
    }));
    const { result } = renderViewer({ kind: 'public', publicId: '73dyMJXG1FLg' });

    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current.activeSeriesId).toBeUndefined();
    expect(result.current.activeSeriesDomain).toBeUndefined();
  });

  it('classifies group totals by group in a group view, and UAT values by SIRUTA in a set without groups', async () => {
    const discrete = discretePreset;
    fetchPayload.mockResolvedValue(recordedRead(discrete));
    const grouped = renderViewer({ kind: 'public', publicId: '73dyMJXG1FLg' });
    await waitFor(() => expect(grouped.result.current.status).toBe('ready'));
    expect(grouped.result.current.bins.binsClassification.groupsBySiruta.has('g-tm')).toBe(true);

    fetchPayload.mockResolvedValue(recordedRead((state) => {
      discrete(state);
      seriesById(state, 'expenses').groupWorkspaceId = 'ws-test-metro';
      (state.groupWorkspaces as Array<{ id: string; groups: unknown[] }>).find((workspace) => workspace.id === 'ws-test-metro')!.groups = [];
    }));
    const noGroups = renderViewer({ kind: 'public', publicId: '73dyMJXG1FLg' });
    await waitFor(() => expect(noGroups.result.current.status).toBe('ready'));
    expect(noGroups.result.current.activeSeriesId).toBe('expenses');
    expect(noGroups.result.current.bins.binsClassification.groupsBySiruta.has('100004')).toBe(true);
  });

  it('keeps a per-inhabitant group whose server value passes the saved filter, and hides one whose value does not (Astra 3)', async () => {
    const rule = { ...createDefaultAdvancedMapAnalyticsValueFilterRule(), operator: 'gt' as const, value: 10 };
    fetchPayload.mockResolvedValue(recordedRead((state) => {
      const expenses = seriesById(state, 'expenses');
      expenses.groupWorkspaceId = 'ws-test-metro';
      (expenses.filter as Record<string, unknown>).normalization = 'per_capita';
      state.activeSeriesId = 'expenses';
      state.valueFilters = { rules: [rule] };
    }));
    // The server answers each requested group by its exact membership.
    const workspaces = (publicRead.data.snapshot.state as unknown as { groupWorkspaces: Array<{ id: string; groups: Array<{ id: string; memberSirutaCodes: string[] }> }> }).groupWorkspaces;
    const members = (groupId: string) => [...(workspaces.find((workspace) => workspace.id === 'ws-test-metro')!.groups.find((group) => group.id === groupId)!.memberSirutaCodes)].sort();
    const groupValue = (groupId: string, value: string) => ({
      memberTerritoryCodes: members(groupId), groupWorkspaceId: 'ws-test-metro', groupId, sourceSeriesId: 'expenses', value, unit: 'RON/loc.', missingYears: [],
    });
    fetchGrouped.mockResolvedValue({
      ...publicRead.data.groupedSeriesData,
      groupValues: [groupValue('g-tm', '50'), groupValue('g-cj', '5'), groupValue('g-ct', '50'), groupValue('g-is', '50')],
    });
    const { result } = renderViewer({ kind: 'public', publicId: '73dyMJXG1FLg' }, parseMapViewerOptions({ series: 'expenses' }));
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current.activeSeriesId).toBe('expenses');
    expect(result.current.groupAggregates.get('g-tm')).toMatchObject({ value: '50' });
    expect(result.current.groupAggregates.get('g-tm')?.filtered).toBeFalsy();
    expect(result.current.groupAggregates.get('g-cj')).toMatchObject({ value: '5', filtered: true });
  });

  it('gives a selected UAT the note its uploaded dataset holds: text, link or Markdown (Astra 7, ME-21)', async () => {
    const datasetPublicId = '00000000-0000-4000-8000-0000000000aa';
    fetchPayload.mockResolvedValue(recordedRead((state) => {
      delete state.activeGroupWorkspaceId;
      state.series.push({ id: 'uploaded', type: 'uploaded-map-dataset', enabled: true, label: 'Note', unit: '', datasetPublicId, config: {} });
      state.activeSeriesId = 'uploaded';
    }));
    const text = { type: 'text', value: { text: 'O notă' } };
    const link = { type: 'link', value: { url: 'https://example.org/raport', label: 'Raport' } };
    const markdown = { type: 'markdown', value: { markdown: '**Notă**' } };
    fetchPublicDataset.mockResolvedValue({
      rows: [
        { sirutaCode: '155243', valueNumber: '1', valueJson: text },
        { sirutaCode: '54975', valueNumber: '2', valueJson: link },
        { sirutaCode: '60419', valueNumber: '3', valueJson: markdown },
        { sirutaCode: '95060', valueNumber: '4', valueJson: null },
      ],
    });
    const { result } = renderViewer({ kind: 'public', publicId: '73dyMJXG1FLg' }, parseMapViewerOptions({ series: 'uploaded' }));
    await waitFor(() => expect(result.current.notesBySiruta.size).toBe(3));
    expect(fetchPublicDataset).toHaveBeenCalledWith(datasetPublicId);
    expect(result.current.notesBySiruta.get('155243')).toEqual(text);
    expect(result.current.notesBySiruta.get('54975')).toEqual(link);
    expect(result.current.notesBySiruta.get('60419')).toEqual(markdown);
  });

  it('never calls the owner\'s dataset API for notes: a series saved with its owner id only has none here (Astra 7)', async () => {
    // The schema allows exactly one of datasetId and datasetPublicId; this one is the owner's.
    fetchPayload.mockResolvedValue(recordedRead((state) => {
      delete state.activeGroupWorkspaceId;
      state.series.push({ id: 'private', type: 'uploaded-map-dataset', enabled: true, label: 'Privat', unit: '', datasetId: '00000000-0000-4000-8000-0000000000cc', config: {} });
      state.activeSeriesId = 'private';
    }));
    const { result } = renderViewer({ kind: 'public', publicId: '73dyMJXG1FLg' }, parseMapViewerOptions({ series: 'private' }));
    await waitFor(() => expect(result.current.status).not.toBe('loading'));
    expect(result.current.mapState.series.some((series) => series.id === 'private')).toBe(true);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(fetchOwnerDataset).not.toHaveBeenCalled();
    expect(fetchPublicDataset).not.toHaveBeenCalled();
    expect(result.current.notesBySiruta.size).toBe(0);
  });

  it('switches to a series the options ask for, only within the group set', async () => {
    fetchPayload.mockResolvedValue(recordedRead((state) => {
      delete state.activeGroupWorkspaceId;
    }));
    const { result } = renderViewer({ kind: 'public', publicId: '73dyMJXG1FLg' }, parseMapViewerOptions({ series: 'population-2021' }));
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current.activeSeriesId).toBe('population-2021');
  });

  it('ME-40: with every series of the active group set off, no series is active by default, never another set\'s', async () => {
    fetchPayload.mockResolvedValue(recordedRead((state) => {
      seriesById(state, 'expenses-metro').enabled = false;
    }));
    const { result } = renderViewer({ kind: 'public', publicId: '73dyMJXG1FLg' });

    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current.activeGroupWorkspace?.id).toBe('ws-test-metro');
    expect(result.current.activeSeriesId).toBeUndefined();
    expect(result.current.valuesBySiruta.size).toBe(0);
    // ME-40 governs the default only: the series of no set stay in the reader's list.
    expect(result.current.series.map((series) => series.id)).toEqual(['expenses', 'population-2021']);
  });

  it('lists the TEST map\'s three series; choosing a series of no set draws it per UAT under the set\'s outlines', async () => {
    fetchPayload.mockResolvedValue(recordedRead(discretePreset));
    const byDefault = renderViewer({ kind: 'public', publicId: '73dyMJXG1FLg' });
    await waitFor(() => expect(byDefault.result.current.status).toBe('ready'));
    expect(byDefault.result.current.series.map((series) => series.id)).toEqual(['expenses', 'population-2021', 'expenses-metro']);
    expect(byDefault.result.current.activeSeriesId).toBe('expenses-metro');
    expect(byDefault.result.current.activeSeriesDomain).toBe('group');

    // The settings write `series=expenses`; the model reads it as the embed options do.
    const search = mapViewerSettingsSearch({ seriesId: 'expenses', display: { outlines: true, labels: true } });
    expect(search.series).toBe('expenses');
    const chosen = renderViewer({ kind: 'public', publicId: '73dyMJXG1FLg' }, parseMapViewerOptions(search));
    await waitFor(() => expect(chosen.result.current.status).toBe('ready'));
    expect(chosen.result.current.activeSeriesId).toBe('expenses');
    expect(chosen.result.current.activeSeriesDomain).toBe('uat');
    expect(chosen.result.current.activeGroupWorkspace?.id).toBe('ws-test-metro');
    expect(chosen.result.current.valuesBySiruta.get('100004')).toBe('45939312.06');
    // Classified per UAT (by SIRUTA), not by group.
    const classified = chosen.result.current.bins.binsClassification.groupsBySiruta;
    expect(classified.has('100004')).toBe(true);
    expect(classified.has('g-tm')).toBe(false);
  });

  it('never offers or honours another group set\'s series', async () => {
    fetchPayload.mockResolvedValue(recordedRead((state) => {
      state.series.push({ id: 'expenses-far', type: 'map-grouped-value-series', enabled: true, label: 'Departe', sourceSeriesId: 'expenses', groupWorkspaceId: 'ws-test-far', aggregation: 'sum' });
    }));
    const { result } = renderViewer({ kind: 'public', publicId: '73dyMJXG1FLg' }, parseMapViewerOptions({ series: 'expenses-far' }));
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current.series.map((series) => series.id)).not.toContain('expenses-far');
    expect(result.current.activeSeriesId).toBe('expenses-metro');
  });

  it('ME-40: a group set whose own series is off never shows the other group set\'s series', async () => {
    fetchPayload.mockResolvedValue(recordedRead((state) => {
      state.activeGroupWorkspaceId = 'ws-test-far';
      state.series.push({
        id: 'expenses-far',
        type: 'map-grouped-value-series',
        enabled: false,
        label: 'Cheltuieli pe orașe depărtate',
        sourceSeriesId: 'expenses',
        groupWorkspaceId: 'ws-test-far',
        aggregation: 'sum',
      });
    }));
    const { result } = renderViewer({ kind: 'public', publicId: '73dyMJXG1FLg' });

    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current.activeGroupWorkspace?.id).toBe('ws-test-far');
    expect(result.current.activeSeriesId).toBeUndefined();
  });

  it('is unavailable for a map that is not public (404)', async () => {
    fetchPayload.mockRejectedValue(new AdvancedMapAnalyticsApiError('Requested map resource was not found.', 404));
    const { result } = renderViewer({ kind: 'public', publicId: 'missing' });
    await waitFor(() => expect(result.current.status).toBe('unavailable'));
  });

  it('is unavailable when a refetch confirms the cached map is gone (404), whatever the cache still holds (Astra 1)', async () => {
    fetchPayload.mockResolvedValue(recordedRead());
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    function Wrapper({ children }: Readonly<{ children: ReactNode }>) {
      return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
    }
    const { result } = renderHook(() => useMapViewerData({ kind: 'public', publicId: '73dyMJXG1FLg' }, defaultOptions), { wrapper: Wrapper });
    await waitFor(() => expect(result.current.status).toBe('ready'));
    fetchPayload.mockRejectedValue(new AdvancedMapAnalyticsApiError('Requested map resource was not found.', 404));
    await client.refetchQueries({ queryKey: ['advanced-map-analytics', 'public', '73dyMJXG1FLg'] });
    await waitFor(() => expect(result.current.status).toBe('unavailable'));
  });

  it('is an error for any other failure', async () => {
    fetchPayload.mockRejectedValue(new AdvancedMapAnalyticsApiError('Advanced map analytics request failed.', 500));
    const { result } = renderViewer({ kind: 'public', publicId: '73dyMJXG1FLg' });
    await waitFor(() => expect(result.current.status).toBe('error'));
  });
});

// The server's side of these cases is in use-map-viewer-data.server.test.tsx.
describe('useMapViewerData on the first browser render', () => {
  const source: MapViewerSource = { kind: 'public', publicId: '73dyMJXG1FLg' };

  /** A query cache as the server leaves it: the map, and optionally the population year and the UAT shapes. */
  function cachedClient(read: unknown, { population }: { population: boolean }): QueryClient {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    client.setQueryData(['advanced-map-analytics', 'public', '73dyMJXG1FLg'], decodePublicMapPayload(read));
    if (population) {
      client.setQueryData(['mapAnnualPopulation', 'UAT', 2025], []);
      client.setQueryData(['geoJsonData', 'UAT'], geometry.data);
    }
    return client;
  }

  function browserStatuses(client: QueryClient): string[] {
    const statuses: string[] = [];
    function Wrapper({ children }: Readonly<{ children: ReactNode }>) {
      return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
    }
    renderHook(() => {
      const model = useMapViewerData(source, defaultOptions);
      statuses.push(model.status);
      return model;
    }, { wrapper: Wrapper });
    return statuses;
  }

  it('is ready from the first render when the cache holds the map and every value', () => {
    expect(browserStatuses(cachedClient(recordedRead(), { population: true }))[0]).toBe('ready');
    expect(fetchGrouped).not.toHaveBeenCalled();
  });

  it('is loading while a value only the browser can load is missing', () => {
    expect(browserStatuses(cachedClient(recordedRead(), { population: false }))[0]).toBe('loading');
  });

  it('is loading when the saved values cannot serve the map, and then asks for them', async () => {
    // S1: a per-inhabitant series with a group set active needs group values the saved bundle does not carry.
    const read = recordedRead((state) => {
      (seriesById(state, 'expenses').filter as Record<string, unknown>).normalization = 'per_capita';
    });
    expect(browserStatuses(cachedClient(read, { population: true }))[0]).toBe('loading');
    await waitFor(() => expect(fetchGrouped).toHaveBeenCalledTimes(1));
  });
});

describe('useMapViewerData with a map state (the entity cards)', () => {
  function executionState(period: { type: 'YEAR' | 'QUARTER'; selection: { interval: { start: string; end: string } } }): AdvancedMapAnalyticsUrlState {
    const series = createDefaultAdvancedMapAnalyticsSeries('line-items-aggregated-yearly');
    if (series.type !== 'line-items-aggregated-yearly') throw new Error('Expected an execution series.');
    return AdvancedMapAnalyticsUrlStateSchema.parse({
      mapName: 'Preview map',
      mapZoom: 7.1,
      mapCenter: [45.2, 24.1],
      activeView: 'analytics',
      series: [{ ...series, id: 'budget', filter: { ...series.filter, report_period: period } }],
    });
  }

  function stateSource(state: AdvancedMapAnalyticsUrlState, overrides?: MapViewerOverrides, description?: string): MapViewerSource {
    return { kind: 'state', state, overrides, ...(description !== undefined ? { description } : {}) };
  }

  function budgetFilter(source: MapViewerSource) {
    const { result } = renderViewer(source);
    const series = result.current.mapState.series.find((entry) => entry.id === 'budget');
    if (!series || series.type !== 'line-items-aggregated-yearly') throw new Error('Expected the execution series.');
    return series.filter;
  }

  it('moves a single-year series to the selected year from the first render', () => {
    expect(budgetFilter(stateSource(executionState({ type: 'YEAR', selection: { interval: { start: '2025', end: '2025' } } }), { selectedYearOverride: 2023 })).report_period)
      .toEqual({ type: 'YEAR', selection: { interval: { start: '2023', end: '2023' } } });
  });

  it('keeps a period of several years', () => {
    expect(budgetFilter(stateSource(executionState({ type: 'YEAR', selection: { interval: { start: '2024', end: '2025' } } }), { selectedYearOverride: 2023 })).report_period)
      .toEqual({ type: 'YEAR', selection: { interval: { start: '2024', end: '2025' } } });
  });

  it('prefers the given report period over the selected year', () => {
    const quarter = { type: 'QUARTER' as const, selection: { interval: { start: '2025-Q2', end: '2025-Q2' } } };
    expect(budgetFilter(stateSource(executionState({ type: 'YEAR', selection: { interval: { start: '2025', end: '2025' } } }), {
      reportPeriodOverride: quarter,
      selectedYearOverride: 2023,
    })).report_period).toEqual(quarter);
  });

  it('applies report type, normalisation, currency, inflation and map name overrides', () => {
    const source = stateSource(executionState({ type: 'YEAR', selection: { interval: { start: '2025', end: '2025' } } }), {
      reportTypeOverride: 'Executie bugetara detaliata',
      normalizationOverride: 'per_capita',
      currencyOverride: 'EUR',
      inflationAdjustedOverride: true,
      mapNameOverride: 'Cheltuieli UAT (2023)',
    });
    expect(budgetFilter(source)).toMatchObject({
      report_type: 'Executie bugetara detaliata',
      normalization: 'per_capita',
      currency: 'EUR',
      inflation_adjusted: true,
    });
    const { result } = renderViewer(source);
    expect(result.current.title).toBe('Cheltuieli UAT (2023)');
  });

  it('forces the map view, keeps the saved viewport, and draws UATs unless told otherwise, as the card does', () => {
    const state = executionState({ type: 'YEAR', selection: { interval: { start: '2025', end: '2025' } } });
    const { result } = renderViewer(stateSource(state, { mapZoomOverride: 9.3, mapCenterOverride: [46.7, 25.1] }, '# About'));
    expect(result.current.mapState).toMatchObject({ activeView: 'map', mapZoom: 7.1, mapCenter: [45.2, 24.1] });
    expect(result.current.mapViewType).toBe('UAT');
    expect(result.current.title).toBe('Preview map');
    expect(result.current.description).toBe('# About');
    expect(result.current.activeSeriesId).toBe('budget');

    const county = renderViewer(stateSource(state, { mapViewType: 'County' }));
    expect(county.result.current.mapViewType).toBe('County');
  });

  it('moves an annual population series with the effective budget year', () => {
    const budget = createDefaultAdvancedMapAnalyticsSeries('line-items-aggregated-yearly');
    if (budget.type !== 'line-items-aggregated-yearly') throw new Error('Expected an execution series.');
    const state = AdvancedMapAnalyticsUrlStateSchema.parse({ series: [
      { ...budget, filter: { ...budget.filter, report_period: { type: 'YEAR', selection: { interval: { start: '2025', end: '2025' } } } } },
      { type: 'geojson-dataset-series', id: 'population', datasetKey: 'annualPopulation', year: 2025 },
    ] });
    const { result } = renderViewer(stateSource(state, { selectedYearOverride: 2023 }));
    expect(result.current.mapState.series.find((series) => series.id === 'population')).toMatchObject({ year: 2023 });
  });

  it('is an error when the values cannot be loaded', async () => {
    fetchGrouped.mockRejectedValue(new Error('boom'));
    const { result } = renderViewer(stateSource(executionState({ type: 'YEAR', selection: { interval: { start: '2025', end: '2025' } } })));
    await waitFor(() => expect(result.current.status).toBe('error'));
  });
});

describe('canServerRenderTableRows (spec §12: the Table view\'s rows in the server HTML)', () => {
  const decoded = (read: unknown) => decodePublicMapPayload(read);

  it('is false while a drawn series needs the population, which only the browser reads', () => {
    // The TEST map draws a population series: its rows wait for the browser.
    expect(canServerRenderTableRows(decoded(recordedRead()))).toBe(false);
  });

  it('is true when the saved bundle serves every series and none needs the population', () => {
    const read = recordedRead((state) => {
      seriesById(state, 'population-2021').enabled = false;
    });
    expect(canServerRenderTableRows(decoded(read))).toBe(true);
  });

  it('is false when the saved bundle cannot serve the map (a per-inhabitant series with a group set)', () => {
    const read = recordedRead((state) => {
      seriesById(state, 'population-2021').enabled = false;
      (seriesById(state, 'expenses').filter as Record<string, unknown>).normalization = 'per_capita';
    });
    expect(canServerRenderTableRows(decoded(read))).toBe(false);
  });
});
