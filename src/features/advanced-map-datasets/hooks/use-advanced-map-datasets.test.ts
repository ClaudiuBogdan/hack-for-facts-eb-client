import { QueryClient } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { AdvancedMapDatasetConnection, AdvancedMapDatasetSummary } from '@/features/advanced-map-datasets/api/schemas';

const listOwnerMock = vi.hoisted(() => vi.fn());
const listPublicMock = vi.hoisted(() => vi.fn());

vi.mock('@/config/env', () => ({ getApiBaseUrl: () => 'https://api.example.com' }));
vi.mock('@/lib/auth', () => ({ hasAuthSession: async () => true }));
vi.mock('@/features/advanced-map-datasets/api/advanced-map-datasets-api', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  listAdvancedMapDatasets: listOwnerMock,
  listPublicAdvancedMapDatasets: listPublicMock,
}));

import {
  SERIES_LIST_PAGE_SIZE,
  advancedMapDatasetsKeys,
  advancedMapDatasetsOwnerPagesQueryOptions,
  advancedMapDatasetsPublicPagesQueryOptions,
} from './use-advanced-map-datasets';

function summary(id: string): AdvancedMapDatasetSummary {
  return {
    id,
    userId: 'u1',
    publicId: null,
    title: id,
    description: null,
    markdown: null,
    markdownText: null,
    unit: null,
    visibility: 'private',
    rowCount: 1,
    referenceCount: 0,
    replacedAt: null,
    createdAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-01T10:00:00.000Z',
  };
}

function page(ids: readonly string[], totalCount: number, hasNextPage: boolean): AdvancedMapDatasetConnection {
  return { nodes: ids.map(summary), pageInfo: { totalCount, hasNextPage, hasPreviousPage: false } };
}

describe('series list pages', () => {
  beforeEach(() => {
    listOwnerMock.mockReset();
    listPublicMock.mockReset();
  });

  it('pages by 100 from offset 0 and stops at the last page', async () => {
    expect(SERIES_LIST_PAGE_SIZE).toBe(100);
    const first = Array.from({ length: 100 }, (_, index) => `a${index}`);
    listOwnerMock.mockResolvedValueOnce(page(first, 102, true)).mockResolvedValueOnce(page(['b0', 'b1'], 102, false));
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    const options = advancedMapDatasetsOwnerPagesQueryOptions('u1');
    const data = await client.fetchInfiniteQuery({ ...options, pages: 2 });
    expect(listOwnerMock.mock.calls).toEqual([[{ limit: 100, offset: 0 }], [{ limit: 100, offset: 100 }]]);
    expect(data.pages.map((entry) => entry.nodes.length)).toEqual([100, 2]);
    expect(options.getNextPageParam(data.pages[1]!, data.pages, 100, data.pageParams)).toBeUndefined();
  });

  it('stops on an empty page even when the server says there is more', () => {
    const options = advancedMapDatasetsOwnerPagesQueryOptions('u1');
    const empty = page([], 5, true);
    expect(options.getNextPageParam(empty, [empty], 0, [0])).toBeUndefined();
  });

  it('keeps the owner pages per account and the public pages for everyone', () => {
    expect(advancedMapDatasetsOwnerPagesQueryOptions('u1').queryKey).toEqual(advancedMapDatasetsKeys.ownerPages('u1'));
    expect(advancedMapDatasetsKeys.ownerPages('u1')).not.toEqual(advancedMapDatasetsKeys.ownerPages('u2'));
    expect(advancedMapDatasetsPublicPagesQueryOptions().queryKey).toEqual(advancedMapDatasetsKeys.publicPages());
    expect(advancedMapDatasetsKeys.ownerPages('u1').slice(0, 1)).toEqual(advancedMapDatasetsKeys.all);
    expect(advancedMapDatasetsKeys.publicPages().slice(0, 1)).toEqual(advancedMapDatasetsKeys.all);
  });

  it('reads the public pages from the public list', async () => {
    listPublicMock.mockResolvedValueOnce(page(['p1'], 1, false));
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const data = await client.fetchInfiniteQuery(advancedMapDatasetsPublicPagesQueryOptions());
    expect(listPublicMock).toHaveBeenCalledWith({ limit: 100, offset: 0 });
    expect(data.pages[0]?.pageInfo.totalCount).toBe(1);
  });
});
