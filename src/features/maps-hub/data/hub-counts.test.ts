import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

const authState = vi.hoisted(() => ({ user: null as { id: string } | null }));
vi.mock('@/lib/auth', () => ({ useOptionalUser: () => authState.user, hasAuthSession: async () => authState.user !== null }));
vi.mock('@/config/env', () => ({ getApiBaseUrl: () => 'https://api.example.com' }));

const listOwnerSeriesSpy = vi.hoisted(() => vi.fn());
const listPublicSeriesSpy = vi.hoisted(() => vi.fn());
const listMapsSpy = vi.hoisted(() => vi.fn());
vi.mock('@/features/advanced-map-datasets/api/advanced-map-datasets-api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/features/advanced-map-datasets/api/advanced-map-datasets-api')>();
  listOwnerSeriesSpy.mockImplementation(actual.listAdvancedMapDatasets);
  listPublicSeriesSpy.mockImplementation(actual.listPublicAdvancedMapDatasets);
  return { ...actual, listAdvancedMapDatasets: listOwnerSeriesSpy, listPublicAdvancedMapDatasets: listPublicSeriesSpy };
});
vi.mock('@/features/advanced-map-analytics/api/advanced-map-analytics-api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/features/advanced-map-analytics/api/advanced-map-analytics-api')>();
  listMapsSpy.mockImplementation(actual.listAdvancedMapAnalyticsMaps);
  return { ...actual, listAdvancedMapAnalyticsMaps: listMapsSpy };
});

import type { AdvancedMapDatasetConnection } from '@/features/advanced-map-datasets/api/schemas';
import type { AdvancedMapAnalyticsMapSummary } from '@/features/advanced-map-analytics/api/schemas';
import { advancedMapDatasetsKeys } from '@/features/advanced-map-datasets/hooks/use-advanced-map-datasets';
import { advancedMapAnalyticsMapsQueryOptions } from '@/features/advanced-map-analytics/hooks/use-advanced-map-analytics';
import { useCachedHubCounts } from './hub-counts';

function signInAs(id: string | null) {
  authState.user = id === null ? null : { id };
}

function connection({ totalCount }: { readonly totalCount: number }): AdvancedMapDatasetConnection {
  return { nodes: [], pageInfo: { totalCount, hasNextPage: totalCount > 0, hasPreviousPage: false } };
}

function wrapper(client: QueryClient) {
  return function Wrapper({ children }: Readonly<{ children: ReactNode }>) {
    return createElement(QueryClientProvider, { client }, children);
  };
}

function renderCounts(client: QueryClient) {
  return renderHook(() => useCachedHubCounts(), { wrapper: wrapper(client) }).result.current;
}

function mapSummary(id: string): AdvancedMapAnalyticsMapSummary {
  return {
    id,
    title: id,
    description: null,
    state: 'private',
    publicId: null,
    snapshotCount: 1,
    lastSnapshotId: null,
    createdAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-01T10:00:00.000Z',
  };
}

describe('cached hub counts', () => {
  afterEach(() => {
    signInAs(null);
    vi.restoreAllMocks();
  });

  it('counts only from the cache, per account, never fetching', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{"ok":true,"data":[]}'));
    signInAs('u1');
    expect(renderCounts(new QueryClient())).toEqual({ maps: null, series: null, publicSeries: null });

    const client = new QueryClient();
    client.setQueryData(advancedMapDatasetsKeys.ownerPages('u1'), { pages: [connection({ totalCount: 37 })], pageParams: [0] });
    client.setQueryData(advancedMapDatasetsKeys.publicPages(), { pages: [connection({ totalCount: 5 })], pageParams: [0] });
    client.setQueryData(advancedMapAnalyticsMapsQueryOptions('u1').queryKey, [mapSummary('m1'), mapSummary('m2')]);
    expect(renderCounts(client)).toEqual({ maps: 2, series: 37, publicSeries: 5 });

    signInAs('u2');
    expect(renderCounts(client)).toEqual({ maps: null, series: null, publicSeries: 5 });

    signInAs(null);
    expect(renderCounts(client)).toEqual({ maps: null, series: null, publicSeries: 5 });

    // A query the hook started would reach these only after `hasAuthSession` resolves.
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(listOwnerSeriesSpy).not.toHaveBeenCalled();
    expect(listPublicSeriesSpy).not.toHaveBeenCalled();
    expect(listMapsSpy).not.toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('follows the cache as lists load and leave', () => {
    signInAs('u1');
    const client = new QueryClient();
    const { result } = renderHook(() => useCachedHubCounts(), { wrapper: wrapper(client) });
    expect(result.current.series).toBeNull();

    act(() => {
      client.setQueryData(advancedMapDatasetsKeys.ownerPages('u1'), { pages: [connection({ totalCount: 0 })], pageParams: [0] });
    });
    expect(result.current.series).toBe(0);

    act(() => {
      client.removeQueries({ queryKey: advancedMapDatasetsKeys.ownerPages('u1') });
    });
    expect(result.current.series).toBeNull();
  });

  it('renders no counts on the server, whatever the cache holds', () => {
    signInAs('u1');
    const client = new QueryClient();
    client.setQueryData(advancedMapDatasetsKeys.ownerPages('u1'), { pages: [connection({ totalCount: 37 })], pageParams: [0] });
    client.setQueryData(advancedMapDatasetsKeys.publicPages(), { pages: [connection({ totalCount: 5 })], pageParams: [0] });
    function Probe() {
      return createElement('span', null, JSON.stringify(useCachedHubCounts()));
    }
    const html = renderToString(createElement(QueryClientProvider, { client }, createElement(Probe)));
    expect(html).toContain('{&quot;maps&quot;:null,&quot;series&quot;:null,&quot;publicSeries&quot;:null}');
  });
});
