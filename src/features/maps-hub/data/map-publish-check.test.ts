import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/auth', () => ({ useOptionalUser: () => null, hasAuthSession: async () => true }));
vi.mock('@/config/env', () => ({ getApiBaseUrl: () => 'https://api.example.com' }));

import { findPrivateSeriesInMap } from './map-publish-check';

const MAP_ID = 'ama_0a1b2c3d';
const SNAPSHOT_ID = 'snap_0a1b2c3d';

const OWN_PRIVATE = { id: '11111111-1111-4111-8111-aaaaaaaaaaa1', publicId: '11111111-1111-4111-8111-bbbbbbbbbbb1' };
const OWN_PRIVATE_BY_PUBLIC_ID = { id: '22222222-2222-4222-8222-aaaaaaaaaaa2', publicId: '22222222-2222-4222-8222-bbbbbbbbbbb2' };
const OWN_UNLISTED = { id: '33333333-3333-4333-8333-aaaaaaaaaaa3', publicId: '33333333-3333-4333-8333-bbbbbbbbbbb3' };
const SOMEONE_ELSES_PUBLIC_ID = '44444444-4444-4444-8444-bbbbbbbbbbb4';
const OWN_PRIVATE_DISABLED = { id: '55555555-5555-4555-8555-aaaaaaaaaaa5', publicId: '55555555-5555-4555-8555-bbbbbbbbbbb5' };
const OWN_PRIVATE_PAGE_TWO = { id: '66666666-6666-4666-8666-aaaaaaaaaaa6', publicId: '66666666-6666-4666-8666-bbbbbbbbbbb6' };

function summaryNode(ids: { readonly id: string; readonly publicId: string }, title: string, visibility: 'private' | 'unlisted' | 'public') {
  return {
    id: ids.id,
    publicId: ids.publicId,
    userId: 'user_author',
    title,
    description: null,
    markdown: null,
    unit: null,
    visibility,
    rowCount: 3,
    replacedAt: null,
    createdAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-01T10:00:00.000Z',
  };
}

function connectionBody(nodes: readonly unknown[], totalCount: number, hasNextPage: boolean) {
  return { ok: true, data: { nodes, pageInfo: { totalCount, hasNextPage, hasPreviousPage: false } } };
}

function uploadedSeries(id: string, reference: { readonly datasetId: string } | { readonly datasetPublicId: string }, enabled = true) {
  return { id, type: 'uploaded-map-dataset', label: id, enabled, ...reference };
}

function snapshotBody(series: readonly unknown[]) {
  return {
    ok: true,
    data: {
      snapshotId: SNAPSHOT_ID,
      createdAt: '2026-12-02T10:00:00.000Z',
      title: 'Hartă',
      description: null,
      mapId: MAP_ID,
      snapshot: {
        title: 'Hartă',
        description: null,
        state: { series, mapName: 'Hartă' },
        savedAt: '2026-12-02T10:00:00.000Z',
      },
    },
  };
}

const PAGE_ONE = connectionBody(
  [
    summaryNode(OWN_PRIVATE, 'Asistență', 'private'),
    summaryNode(OWN_PRIVATE_BY_PUBLIC_ID, 'Școli', 'private'),
    summaryNode(OWN_UNLISTED, 'Spitale', 'unlisted'),
  ],
  5,
  true
);
const PAGE_TWO = connectionBody(
  [summaryNode(OWN_PRIVATE_DISABLED, 'Drumuri', 'private'), summaryNode(OWN_PRIVATE_PAGE_TWO, 'Parcuri', 'private')],
  5,
  false
);

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status });
}

describe('findPrivateSeriesInMap', () => {
  const fetchMock = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>();
  let snapshot: Response | (() => Response);

  function requestedPaths(): string[] {
    return fetchMock.mock.calls.map(([url]) => new URL(url).pathname + new URL(url).search);
  }

  beforeEach(() => {
    fetchMock.mockReset();
    snapshot = () => json(snapshotBody([]));
    fetchMock.mockImplementation(async (url) => {
      const target = new URL(url);
      if (target.pathname === `/api/v1/advanced-map-analytics/maps/${MAP_ID}/snapshots/${SNAPSHOT_ID}`) {
        return typeof snapshot === 'function' ? snapshot() : snapshot;
      }
      if (target.pathname === '/api/v1/advanced-map-datasets') {
        return json(target.searchParams.get('offset') === '0' ? PAGE_ONE : PAGE_TWO);
      }
      return json({ ok: false, error: 'NotFoundError', message: 'unexpected request' }, 404);
    });
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('names the author’s private series the saved version uses, by id or by public id, in the map order', async () => {
    snapshot = () =>
      json(
        snapshotBody([
          uploadedSeries('s-page-two', { datasetId: OWN_PRIVATE_PAGE_TWO.id }),
          uploadedSeries('s-by-id', { datasetId: OWN_PRIVATE.id }),
          uploadedSeries('s-by-public-id', { datasetPublicId: OWN_PRIVATE_BY_PUBLIC_ID.publicId }),
          uploadedSeries('s-unlisted', { datasetId: OWN_UNLISTED.id }),
          uploadedSeries('s-someone-else', { datasetPublicId: SOMEONE_ELSES_PUBLIC_ID }),
          uploadedSeries('s-disabled', { datasetId: OWN_PRIVATE_DISABLED.id }, false),
          uploadedSeries('s-by-id-again', { datasetPublicId: OWN_PRIVATE.publicId }),
        ])
      );

    await expect(findPrivateSeriesInMap({ mapId: MAP_ID, lastSnapshotId: SNAPSHOT_ID })).resolves.toEqual([
      { id: OWN_PRIVATE_PAGE_TWO.id, title: 'Parcuri' },
      { id: OWN_PRIVATE.id, title: 'Asistență' },
      { id: OWN_PRIVATE_BY_PUBLIC_ID.id, title: 'Școli' },
      { id: OWN_PRIVATE_DISABLED.id, title: 'Drumuri' },
    ]);
  });

  it('reads the saved version and the series summaries page by page, nothing else', async () => {
    snapshot = () => json(snapshotBody([uploadedSeries('s-by-id', { datasetId: OWN_PRIVATE.id })]));

    await findPrivateSeriesInMap({ mapId: MAP_ID, lastSnapshotId: SNAPSHOT_ID });

    const paths = requestedPaths();
    expect(paths).toContain(`/api/v1/advanced-map-analytics/maps/${MAP_ID}/snapshots/${SNAPSHOT_ID}`);
    expect(paths.filter((path) => path.startsWith('/api/v1/advanced-map-datasets'))).toEqual([
      '/api/v1/advanced-map-datasets?limit=100&offset=0',
      '/api/v1/advanced-map-datasets?limit=100&offset=3',
    ]);
    expect(paths).toHaveLength(3);
    expect(paths.some((path) => path === `/api/v1/advanced-map-analytics/maps/${MAP_ID}`)).toBe(false);
    expect(paths.some((path) => /^\/api\/v1\/advanced-map-datasets\/[^?]/u.test(path))).toBe(false);
  });

  it('has nothing to name for a saved version without uploaded series', async () => {
    await expect(findPrivateSeriesInMap({ mapId: MAP_ID, lastSnapshotId: SNAPSHOT_ID })).resolves.toEqual([]);
  });

  it('rejects when the saved version cannot be read, without retrying', async () => {
    snapshot = () => json({ ok: false, error: 'InternalError', message: 'boom' }, 500);
    await expect(findPrivateSeriesInMap({ mapId: MAP_ID, lastSnapshotId: SNAPSHOT_ID })).rejects.toMatchObject({ status: 500 });
    expect(requestedPaths().filter((path) => path.includes('/snapshots/'))).toHaveLength(1);
  });

  it('rejects when a page of the series list cannot be read', async () => {
    snapshot = () => json(snapshotBody([uploadedSeries('s-by-id', { datasetId: OWN_PRIVATE.id })]));
    fetchMock.mockImplementation(async (url) => {
      const target = new URL(url);
      if (target.pathname.includes('/snapshots/')) return typeof snapshot === 'function' ? snapshot() : snapshot;
      if (target.searchParams.get('offset') === '0') return json(PAGE_ONE);
      throw new TypeError('Failed to fetch');
    });
    await expect(findPrivateSeriesInMap({ mapId: MAP_ID, lastSnapshotId: SNAPSHOT_ID })).rejects.toThrow('Failed to fetch');
  });
});
