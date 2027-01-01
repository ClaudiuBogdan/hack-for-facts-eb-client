import { beforeEach, describe, expect, it, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToString } from 'react-dom/server';
import publicRead from './__fixtures__/public-read-test-map.json';
import type { MapViewerSource } from './map-viewer-model';
import { parseMapViewerOptions } from './map-viewer-options';

const fetchGrouped = vi.hoisted(() => vi.fn());
const geometry = vi.hoisted(() => ({ type: 'FeatureCollection', features: [] }));

vi.mock('@/features/advanced-map-analytics/api/advanced-map-analytics-transport', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/advanced-map-analytics/api/advanced-map-analytics-transport')>()),
  fetchPublicMapPayload: vi.fn(),
}));
vi.mock('@/features/advanced-map-analytics/analytics-map-warmup', () => ({ warmAdvancedAnalyticsMapResources: vi.fn() }));
vi.mock('@/lib/auth', () => ({ useOptionalUser: () => null, hasAuthSession: () => false }));
vi.mock('@/lib/api/map-series', () => ({ fetchGroupedSeriesData: fetchGrouped }));
vi.mock('@/lib/api/map-population', () => ({ fetchMapPopulation: vi.fn() }));

type RecordedState = Record<string, unknown> & { series: Array<Record<string, unknown>> };

function recordedRead(edit?: (state: RecordedState) => void): unknown {
  const data = structuredClone(publicRead.data) as unknown as { snapshot: { state: RecordedState } };
  edit?.(data.snapshot.state);
  return data;
}

const source: MapViewerSource = { kind: 'public', publicId: '73dyMJXG1FLg' };

async function serverStatus(read: unknown, { population }: { population: boolean }): Promise<string> {
  const { decodePublicMapPayload } = await import('@/features/advanced-map-analytics/api/advanced-map-analytics-api');
  const { geoJsonQueryOptions } = await import('@/hooks/useGeoJson');
  const { useMapViewerData } = await import('./use-map-viewer-data');
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  client.setQueryData(['advanced-map-analytics', 'public', '73dyMJXG1FLg'], decodePublicMapPayload(read));
  if (population) {
    client.setQueryData(['mapAnnualPopulation', 'UAT', 2025], []);
    client.setQueryData(geoJsonQueryOptions('UAT').queryKey, geometry);
  }
  const options = parseMapViewerOptions({});
  function Probe() {
    return <span>{useMapViewerData(source, options).status}</span>;
  }
  return renderToString(<QueryClientProvider client={client}><Probe /></QueryClientProvider>);
}

// The server render: no window, so the shared hooks, loaded afresh, keep their browser-only queries off as on the
// real server. The config's `unstubGlobals` gives the window back after each test.
beforeEach(() => {
  vi.stubGlobal('window', undefined);
  vi.resetModules();
  fetchGrouped.mockReset();
});

describe('opensWithRefusedSeries', () => {
  const refusedInsMap = async (activeSeriesId: string, warnings: unknown[]) => {
    const { decodePublicMapPayload } = await import('@/features/advanced-map-analytics/api/advanced-map-analytics-api');
    const read = recordedRead((state) => {
      state.activeGroupWorkspaceId = undefined;
      state.series.push({ id: 'ins', type: 'ins-series', enabled: true }, { id: 'calc', type: 'aggregated-series-calculation', enabled: true, calculation: { op: 'sum', args: ['ins', 1] } });
      state.activeSeriesId = activeSeriesId;
    }) as { groupedSeriesData: { warnings?: unknown[] } };
    read.groupedSeriesData.warnings = warnings;
    return decodePublicMapPayload(read);
  };
  const refusal = { type: 'INS_MAP_SELECTION_REFUSED', seriesId: 'ins', message: 'The INS selection is refused.' };

  it.each([
    ['the refused series', 'ins', [refusal], true],
    ['a series made from it', 'calc', [refusal], true],
    ['another series', 'expenses', [refusal], false],
    ['a series the API accepts', 'ins', [], false],
  ])('a map saved on %s', async (_label, activeSeriesId, warnings, expected) => {
    const { opensWithRefusedSeries } = await import('./use-map-viewer-data');
    expect(opensWithRefusedSeries(await refusedInsMap(activeSeriesId, warnings))).toBe(expected);
  });

  it('follows the page when the saved series is gone, and says nothing without figures or without series', async () => {
    const { opensWithRefusedSeries } = await import('./use-map-viewer-data');
    const map = await refusedInsMap('gone', [refusal]);
    const config = map.lastSnapshot.config;
    const withSeries = (series: typeof config.series) => ({ ...map, lastSnapshot: { ...map.lastSnapshot, config: { ...config, series } } });
    const ins = config.series.filter(({ id }) => id === 'ins');
    const others = config.series.filter(({ id }) => id === 'expenses');
    expect(opensWithRefusedSeries(withSeries([...ins, ...others]))).toBe(true);
    expect(opensWithRefusedSeries(withSeries([...others, ...ins]))).toBe(false);
    expect(opensWithRefusedSeries(withSeries([]))).toBe(false);
    expect(opensWithRefusedSeries({ ...withSeries(ins), groupedSeriesData: undefined })).toBe(false);
  });
});

describe('useMapViewerData on the server', () => {
  it('renders without a window', () => {
    expect(typeof window).toBe('undefined');
  });

  it('is ready when the cache holds the map and every value, as the first browser render is', async () => {
    expect(await serverStatus(recordedRead(), { population: true })).toContain('>ready<');
  });

  it('is loading while a value only the browser can load is missing, as the first browser render is', async () => {
    expect(await serverStatus(recordedRead(), { population: false })).toContain('>loading<');
  });

  it('is loading when the saved values cannot serve the map (S1), as the first browser render is', async () => {
    const read = recordedRead((state) => {
      const expenses = state.series.find((series) => series.id === 'expenses') as { filter: Record<string, unknown> };
      expenses.filter.normalization = 'per_capita';
    });
    expect(await serverStatus(read, { population: true })).toContain('>loading<');
    expect(fetchGrouped).not.toHaveBeenCalled();
  });
});
