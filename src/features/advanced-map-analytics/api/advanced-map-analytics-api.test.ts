import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/auth', () => ({
  hasAuthSession: vi.fn(),
}));

vi.mock('@/config/env', () => ({
  getApiBaseUrl: vi.fn(() => 'https://api.example.com'),
}));

import { hasAuthSession } from '@/lib/auth';
import { authStore, resetAuthStoreForTests } from '@/lib/auth/auth-store';
import { configureBrowserApi } from '@/lib/api/request-credentials';
import { AdvancedMapAnalyticsUrlStateSchema } from '@/schemas/advanced-map-analytics';
import { API_FETCH_REFERRER_POLICY } from '@/lib/api/fetch-options';
import {
  AdvancedMapAnalyticsApiError,
  prepareAdvancedMapAnalyticsMapDelete,
  createAdvancedMapAnalyticsMap,
  createAdvancedMapAnalyticsSnapshot,
  deleteAdvancedMapAnalyticsMap,
  getAdvancedMapAnalyticsMap,
  decodePublicMapPayload,
  listAdvancedMapAnalyticsSnapshots,
  listAdvancedMapAnalyticsMaps,
  updateAdvancedMapAnalyticsMap,
} from './advanced-map-analytics-api';
import { fetchPublicMapPayload } from './advanced-map-analytics-transport';
import { normalizeMapDetail, normalizeSnapshot, normalizeSnapshotsList } from './schemas';

function createMockMapDetail(config = AdvancedMapAnalyticsUrlStateSchema.parse({})) {
  return {
    mapId: 'map_123',
    visibility: 'private',
    title: 'My map',
    description: null,
    publicId: null,
    snapshotCount: 1,
    lastSnapshotId: 'snap_123',
    createdAt: '2026-03-01T10:00:00.000Z',
    updatedAt: '2026-03-01T10:00:00.000Z',
    lastSnapshot: {
      title: 'My map',
      description: null,
      state: config,
      savedAt: '2026-03-01T10:00:00.000Z',
    },
  };
}

function createMockGroupedSeriesData(seriesId = 'series_1') {
  return {
    manifest: {
      generated_at: '2026-03-01T10:00:00.000Z',
      format: 'wide_matrix_v1' as const,
      granularity: 'UAT' as const,
      series: [
        {
          series_id: seriesId,
          unit: 'RON',
          defined_value_count: 1,
        },
      ],
    },
    payload: {
      mime: 'text/csv' as const,
      compression: 'none' as const,
      data: `siruta_code,${seriesId}\n1001,10`,
    },
    warnings: [],
  };
}

describe('advanced-map-analytics api client', () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('fetch', fetchMock);
  });

  it('creates map with auth and normalized payload', async () => {
    vi.mocked(hasAuthSession).mockResolvedValue(true);
    const mapState = AdvancedMapAnalyticsUrlStateSchema.parse({ mapName: 'Shared map' });

    fetchMock.mockResolvedValue({
      ok: true,
      status: 201,
      statusText: 'OK',
      text: vi.fn().mockResolvedValue(JSON.stringify({ ok: true, data: createMockMapDetail(mapState) })),
    } satisfies Partial<Response>);

    const result = await createAdvancedMapAnalyticsMap({
      config: mapState,
      schemaVersion: mapState.version,
      state: 'private',
      title: 'Shared map',
    });

    expect(result.id).toBe('map_123');
    expect(result.snapshotCount).toBe(1);
    expect(result.lastSnapshot.config.mapName).toBe('Shared map');

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://api.example.com/api/v1/advanced-map-analytics/maps');
    expect(init.referrerPolicy).toBe(API_FETCH_REFERRER_POLICY);
    expect(init.headers).toEqual(
      expect.objectContaining({

        'Content-Type': 'application/json',
      })
    );

    expect(init.body).toBe(
      JSON.stringify({
        title: 'Shared map',
        description: undefined,
        visibility: 'private',
        state: mapState,
        schemaVersion: mapState.version,
      })
    );
  });

  it('saves snapshot with separate snapshot description and mapPatch description', async () => {
    vi.mocked(hasAuthSession).mockResolvedValue(true);
    const mapState = AdvancedMapAnalyticsUrlStateSchema.parse({ mapName: 'Snapshot map' });

    fetchMock.mockResolvedValue({
      ok: true,
      status: 201,
      statusText: 'Created',
      text: vi.fn().mockResolvedValue(
        JSON.stringify({
          ok: true,
          data: {
            snapshotId: 'snap_123',
            createdAt: '2026-03-01T10:00:00.000Z',
            schemaVersion: 1,
            stateAtSave: 'private',
            title: 'Checkpoint title',
            description: 'Snapshot note',
            config: mapState,
          },
        })
      ),
    } satisfies Partial<Response>);

    const result = await createAdvancedMapAnalyticsSnapshot('map_123', {
      config: mapState,
      schemaVersion: mapState.version,
      title: 'Checkpoint title',
      description: 'Snapshot note',
      stateAtSave: 'private',
      mapPatch: {
        description: '## Map markdown description',
      },
    });

    expect(result.description).toBe('Snapshot note');

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://api.example.com/api/v1/advanced-map-analytics/maps/map_123/snapshots');
    expect(init.method).toBe('POST');

    const body = JSON.parse(String(init.body)) as Record<string, unknown>;
    expect(body).toEqual({
      state: mapState,
      title: 'Checkpoint title',
      description: 'Snapshot note',
      mapPatch: {
        title: 'Checkpoint title',
        visibility: 'private',
        description: '## Map markdown description',
      },
    });
  });

  it('throws explicit 401 error when token is missing', async () => {
    vi.mocked(hasAuthSession).mockResolvedValue(false);

    await expect(listAdvancedMapAnalyticsMaps()).rejects.toThrow(
      'Sign in required for advanced map analytics.'
    );

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('deletes map with auth and delete method', async () => {
    vi.mocked(hasAuthSession).mockResolvedValue(true);

    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      statusText: 'OK',
      text: vi.fn().mockResolvedValue(JSON.stringify({ ok: true })),
    } satisfies Partial<Response>);

    await deleteAdvancedMapAnalyticsMap('map_123');

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://api.example.com/api/v1/advanced-map-analytics/maps/map_123');
    expect(init.method).toBe('DELETE');
    expect(init.referrerPolicy).toBe(API_FETCH_REFERRER_POLICY);
    expect(init.headers).toEqual(
      expect.objectContaining({
      })
    );
  });

  describe('prepared map delete', () => {
    beforeEach(() => {
      resetAuthStoreForTests();
      configureBrowserApi({ getBearer: async () => 'token' });
      authStore.publishClerk({ isLoaded: true, isSignedIn: true, user: { id: 'u1' } }, { signOut: async () => {} });
    });

    afterEach(() => {
      configureBrowserApi(undefined);
      resetAuthStoreForTests();
    });

    it('sends a keepalive DELETE to the map with the bearer', async () => {
      fetchMock.mockResolvedValue(new Response('{"ok":true}'));

      const prepared = await prepareAdvancedMapAnalyticsMapDelete('map/1');
      expect(fetchMock).not.toHaveBeenCalled();
      await prepared.send();

      const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(url).toBe('https://api.example.com/api/v1/advanced-map-analytics/maps/map%2F1');
      expect(init).toMatchObject({ method: 'DELETE', keepalive: true, referrerPolicy: API_FETCH_REFERRER_POLICY });
      expect(new Headers(init.headers).get('authorization')).toBe('Bearer token');
    });

    it('rejects a refusal with the map API error and its status', async () => {
      fetchMock.mockResolvedValue(new Response('{"ok":false,"error":"InternalError","message":"boom"}', { status: 500 }));

      const prepared = await prepareAdvancedMapAnalyticsMapDelete('map_1');
      const failure = await prepared.send().catch((error: unknown) => error);

      expect(failure).toBeInstanceOf(AdvancedMapAnalyticsApiError);
      expect(failure).toMatchObject({ status: 500, message: 'boom' });
    });

    it('rejects a body that is not the envelope with the map API error and its status', async () => {
      fetchMock.mockResolvedValue(new Response('{"foo":1}', { status: 502 }));

      const prepared = await prepareAdvancedMapAnalyticsMapDelete('map_1');
      const failure = await prepared.send().catch((error: unknown) => error);

      expect(failure).toBeInstanceOf(AdvancedMapAnalyticsApiError);
      expect(failure).toMatchObject({ status: 502, type: null });
    });

    it('resolves a 404: the map is already gone', async () => {
      fetchMock.mockResolvedValue(new Response('{"ok":false,"error":"NotFoundError","message":"gone"}', { status: 404 }));

      const prepared = await prepareAdvancedMapAnalyticsMapDelete('map_1');
      await expect(prepared.send()).resolves.toBeUndefined();
    });

    it('words a refusal as every owner request does (the transport error builder)', async () => {
      fetchMock.mockResolvedValue(new Response('{"ok":false,"error":"ForbiddenError","message":"no"}', { status: 403 }));

      const prepared = await prepareAdvancedMapAnalyticsMapDelete('map_1');
      const failure = await prepared.send().catch((error: unknown) => error);

      expect(failure).toBeInstanceOf(AdvancedMapAnalyticsApiError);
      expect(failure).toMatchObject({
        status: 403,
        message: 'You do not have access to this map resource. Please contact support if you need assistance.',
      });
    });
  });

  it('keeps each map’s last saved version id in the list, null when absent', async () => {
    vi.mocked(hasAuthSession).mockResolvedValue(true);
    const summary = {
      mapId: 'map_1',
      title: 'A',
      description: null,
      visibility: 'private',
      publicId: null,
      snapshotCount: 2,
      viewCount: 0,
      createdAt: '2026-03-01T10:00:00.000Z',
      updatedAt: '2026-03-01T10:00:00.000Z',
    };
    fetchMock.mockResolvedValue(
      new Response(
        JSON.stringify({
          ok: true,
          data: [
            { ...summary, lastSnapshotId: 'snap_2' },
            { ...summary, mapId: 'map_2', lastSnapshotId: null },
            { ...summary, mapId: 'map_3' },
            { ...summary, mapId: 'map_4', last_snapshot_id: 'snap_4' },
            { ...summary, mapId: 'map_5', lastSnapshotId: '' },
          ],
        })
      )
    );

    const maps = await listAdvancedMapAnalyticsMaps();

    expect(maps.map((map) => [map.id, map.lastSnapshotId])).toEqual([
      ['map_1', 'snap_2'],
      ['map_2', null],
      ['map_3', null],
      ['map_4', 'snap_4'],
      ['map_5', null],
    ]);
  });

  it('turns a body that is not the envelope into the map API error with its status', async () => {
    vi.mocked(hasAuthSession).mockResolvedValue(true);
    fetchMock.mockResolvedValue(new Response('{"foo":1}', { status: 502 }));

    const failure = await listAdvancedMapAnalyticsMaps().catch((error: unknown) => error);

    expect(failure).toBeInstanceOf(AdvancedMapAnalyticsApiError);
    expect(failure).toMatchObject({ status: 502, type: null });
  });

  it('keeps the server’s error identifier as the type of a refused publish', async () => {
    vi.mocked(hasAuthSession).mockResolvedValue(true);
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({ ok: false, error: 'InvalidInputError', message: 'Public maps can reference only unlisted or public uploaded datasets' }),
        { status: 400 }
      )
    );
    const refused = await updateAdvancedMapAnalyticsMap('map_1', { state: 'public' }).catch((error: unknown) => error);
    expect(refused).toBeInstanceOf(AdvancedMapAnalyticsApiError);
    expect(refused).toMatchObject({ status: 400, type: 'InvalidInputError' });

    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ ok: false, error: 'ForbiddenError', message: 'no' }), { status: 403 }));
    const forbidden = await updateAdvancedMapAnalyticsMap('map_1', { state: 'public' }).catch((error: unknown) => error);
    expect(forbidden).toMatchObject({ status: 403, type: 'ForbiddenError' });
  });

  it('gives no type for a status text in the error field', async () => {
    vi.mocked(hasAuthSession).mockResolvedValue(true);
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ statusCode: 400, code: 'FST_ERR_VALIDATION', error: 'Bad Request', message: 'body/visibility must be equal to one of the allowed values' }), {
        status: 400,
      })
    );

    const failure = await updateAdvancedMapAnalyticsMap('map_1', { state: 'public' }).catch((error: unknown) => error);

    expect(failure).toBeInstanceOf(AdvancedMapAnalyticsApiError);
    expect(failure).toMatchObject({ status: 400, type: null });
  });

  it('maps 403 response to explicit allowlist error', async () => {
    vi.mocked(hasAuthSession).mockResolvedValue(true);

    fetchMock.mockResolvedValue({
      ok: false,
      status: 403,
      statusText: 'Forbidden',
      text: vi.fn().mockResolvedValue(JSON.stringify({ ok: false, error: 'ForbiddenError' })),
    } satisfies Partial<Response>);

    await expect(listAdvancedMapAnalyticsMaps()).rejects.toThrow(
      'You do not have access to this map resource.'
    );
  });

  it('keeps server pagination and forwards page query params for snapshots list', async () => {
    vi.mocked(hasAuthSession).mockResolvedValue(true);
    const mapState = AdvancedMapAnalyticsUrlStateSchema.parse({ mapName: 'Page snapshot map' });

    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      statusText: 'OK',
      text: vi.fn().mockResolvedValue(
        JSON.stringify({
          ok: true,
          data: {
            snapshots: [
              {
                snapshotId: '',
                createdAt: '2026-03-01T10:00:00.000Z',
                schemaVersion: 1,
                stateAtSave: 'private',
                title: 'Page snapshot',
                description: null,
                config: mapState,
              },
            ],
            page: 2,
            pageSize: 10,
            total: 25,
            hasNextPage: true,
          },
        })
      ),
    } satisfies Partial<Response>);

    const result = await listAdvancedMapAnalyticsSnapshots('map_123', { page: 2, pageSize: 10 });

    expect(result.page).toBe(2);
    expect(result.pageSize).toBe(10);
    expect(result.total).toBe(25);
    expect(result.hasNextPage).toBe(true);
    expect(result.snapshots).toHaveLength(1);

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://api.example.com/api/v1/advanced-map-analytics/maps/map_123/snapshots?page=2&pageSize=10');
    expect(init.method).toBe('GET');
    expect(init.headers).toEqual(
      expect.objectContaining({
      })
    );
  });

  it('fetches public map without auth header', async () => {
    const mapState = AdvancedMapAnalyticsUrlStateSchema.parse({ mapName: 'Public map' });
    const groupedSeriesData = createMockGroupedSeriesData();

    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      statusText: 'OK',
      text: vi.fn().mockResolvedValue(
        JSON.stringify({
          ok: true,
          data: {
            mapId: 'map_123',
            publicId: 'map_public',
            title: 'Public map',
            description: null,
            snapshotId: 'snap_public',
            snapshot: {
              title: 'Public map',
              description: null,
              state: mapState,
              savedAt: '2026-03-01T10:00:00.000Z',
            },
            groupedSeriesData,
            updatedAt: '2026-03-01T10:00:00.000Z',
          },
        })
      ),
    } satisfies Partial<Response>);

    const result = decodePublicMapPayload(await fetchPublicMapPayload('map_public'));

    expect(result.lastSnapshot.snapshotId).toBe('snap_public');
    expect(result.lastSnapshot.config.mapName).toBe('Public map');
    expect(result.groupedSeriesData).toEqual(groupedSeriesData);

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://api.example.com/api/v1/advanced-map-analytics/public/map_public');
    expect(init.headers).toBeUndefined();
  });

  it('parses bundled grouped-series data from owner map detail endpoint', async () => {
    vi.mocked(hasAuthSession).mockResolvedValue(true);
    const mapState = AdvancedMapAnalyticsUrlStateSchema.parse({ mapName: 'Owner map' });
    const groupedSeriesData = createMockGroupedSeriesData('owner_series');

    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      statusText: 'OK',
      text: vi.fn().mockResolvedValue(
        JSON.stringify({
          ok: true,
          data: {
            ...createMockMapDetail(mapState),
            groupedSeriesData,
          },
        })
      ),
    } satisfies Partial<Response>);

    const result = await getAdvancedMapAnalyticsMap('map_123');

    expect(result.lastSnapshot.config.mapName).toBe('Owner map');
    expect(result.groupedSeriesData).toEqual(groupedSeriesData);
  });

  it('throws when owner map detail response misses grouped-series bundled data', async () => {
    vi.mocked(hasAuthSession).mockResolvedValue(true);
    const mapState = AdvancedMapAnalyticsUrlStateSchema.parse({ mapName: 'Owner map' });

    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      statusText: 'OK',
      text: vi.fn().mockResolvedValue(
        JSON.stringify({
          ok: true,
          data: createMockMapDetail(mapState),
        })
      ),
    } satisfies Partial<Response>);

    await expect(getAdvancedMapAnalyticsMap('map_123')).rejects.toThrow(
      'Owner map detail response missing grouped-series bundled data.'
    );
  });

  it('takes a public map without its figures, for a reader who set how long to wait for them', async () => {
    const mapState = AdvancedMapAnalyticsUrlStateSchema.parse({ mapName: 'Public map' });

    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      statusText: 'OK',
      text: vi.fn().mockResolvedValue(
        JSON.stringify({
          ok: true,
          data: {
            mapId: 'map_123',
            publicId: 'map_public',
            title: 'Public map',
            description: null,
            snapshotId: 'snap_public',
            snapshot: {
              title: 'Public map',
              description: null,
              state: mapState,
              savedAt: '2026-03-01T10:00:00.000Z',
            },
            updatedAt: '2026-03-01T10:00:00.000Z',
          },
        })
      ),
    } satisfies Partial<Response>);

    const map = decodePublicMapPayload(await fetchPublicMapPayload('map_public', { figuresWaitMs: 1500 }));

    expect(map.title).toBe('Public map');
    expect(map.groupedSeriesData).toBeUndefined();
    expect(String(fetchMock.mock.lastCall?.[0])).toMatch(/\/public\/map_public\?figuresWaitMs=1500$/u);
    // A reader who needs the whole map is told that its figures are missing.
    const payload = await fetchPublicMapPayload('map_public');
    expect(() => decodePublicMapPayload(payload, { whole: true })).toThrow('Public map response without its figures.');
  });

  it.each([{}, { publicId: 'map_public' }, { publicId: 'map_public', snapshot: {} }, { publicId: 'map_public', snapshot: [] }, { publicId: 'map_public', snapshot: { state: [] } }, { publicId: ' ', snapshot: { state: {} } }, { publicId: 123, snapshot: { state: {} } }, null])('refuses an answer without a map, never an empty untitled one: %j', (payload) => {
    expect(() => decodePublicMapPayload(payload)).toThrow('Public map response without a map.');
  });

  it('refuses an author’s saved map it cannot read, never an empty map in its place', () => {
    const state = { ...AdvancedMapAnalyticsUrlStateSchema.parse({ mapName: 'Harta' }), mapZoom: 99 };
    for (const snapshot of [{ title: 'Harta', state }, { title: 'Harta', state: null }, { title: 'Harta' }, null]) {
      expect(() => normalizeSnapshot({ snapshotId: 's1', title: 'Harta', snapshot }), JSON.stringify(snapshot)).toThrow();
      if (snapshot) expect(() => normalizeMapDetail({ mapId: 'm1', title: 'Harta', lastSnapshot: snapshot })).toThrow();
    }
  });

  it('shows a public map it cannot read as an empty one, under its own title', () => {
    const state = { ...AdvancedMapAnalyticsUrlStateSchema.parse({ mapName: 'Harta' }), mapZoom: 99 };
    const map = decodePublicMapPayload({ publicId: 'map_public', title: 'Harta', snapshot: { title: 'Harta', state } });
    expect([map.title, map.lastSnapshot.config]).toEqual(['Harta', AdvancedMapAnalyticsUrlStateSchema.parse({})]);
  });

  it.each([
    ['a saved map whose version did not come', { lastSnapshotId: 'snap_123', snapshotCount: 0 }, true],
    ['a saved map that came without the version and its id', { lastSnapshotId: null, snapshotCount: 1 }, true],
    ['a map never saved', { lastSnapshotId: null, snapshotCount: 0 }, false],
  ])('reads %s as it is', async (_name, saved, refused) => {
    vi.mocked(hasAuthSession).mockResolvedValue(true);
    const data = { ...createMockMapDetail(), ...saved, lastSnapshot: null, groupedSeriesData: createMockGroupedSeriesData() };
    fetchMock.mockResolvedValue({ ok: true, status: 200, statusText: 'OK', text: vi.fn().mockResolvedValue(JSON.stringify({ ok: true, data })) } satisfies Partial<Response>);
    const read = getAdvancedMapAnalyticsMap('map_123');
    if (refused) await expect(read).rejects.toThrow('Owner map detail response missing the saved version.');
    else expect((await read).lastSnapshot.config.series).toEqual([]);
  });

  it('renames or hides a map whose saved state it cannot read', async () => {
    vi.mocked(hasAuthSession).mockResolvedValue(true);
    const saved = createMockMapDetail();
    const data = { ...saved, title: 'Nou', lastSnapshot: { ...saved.lastSnapshot, state: { mapZoom: 99 } } };
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ ok: true, data })));
    await expect(updateAdvancedMapAnalyticsMap('map_123', { title: 'Nou', state: 'private' })).resolves.toMatchObject({ id: 'map_123', title: 'Nou', state: 'private' });
  });

  it('reads the versions of a map, one of which it cannot read', async () => {
    vi.mocked(hasAuthSession).mockResolvedValue(true);
    const version = (id: string) => ({ snapshotId: id, title: id, createdAt: '2026-03-01T10:00:00.000Z' });
    const states: Record<string, unknown> = { s1: AdvancedMapAnalyticsUrlStateSchema.parse({ mapName: 'Prima' }), s2: { mapZoom: 99 } };
    fetchMock.mockImplementation(async (url: string) => {
      const id = /snapshots\/(s\d)$/.exec(url)?.[1];
      return new Response(JSON.stringify({ ok: true, data: id ? { ...version(id), snapshot: { title: id, state: states[id] } } : [version('s2'), version('s1')] }));
    });
    const { snapshots } = await listAdvancedMapAnalyticsSnapshots('map_123');
    expect(snapshots.map(({ title, config }) => [title, config.mapName])).toEqual([['s2', AdvancedMapAnalyticsUrlStateSchema.parse({}).mapName], ['s1', 'Prima']]);
  });

  it('lists the versions whatever one of them holds, and opens a map never saved as an empty one', () => {
    const versions = [{ snapshotId: 's2', title: 'A doua', snapshot: { state: { mapZoom: 99 } } }, { snapshotId: 's1', title: 'Prima' }];
    expect(normalizeSnapshotsList(versions).snapshots.map((version) => version.title)).toEqual(['A doua', 'Prima']);
    expect(normalizeMapDetail({ mapId: 'm1', title: 'Harta', lastSnapshot: null }).lastSnapshot.config.series).toEqual([]);
  });

  it('returns a helpful message when public endpoint is called with an internal map id', async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      status: 404,
      statusText: 'Not Found',
      text: vi.fn().mockResolvedValue(JSON.stringify({ ok: false, error: 'NotFoundError' })),
    } satisfies Partial<Response>);

    await expect(
      fetchPublicMapPayload('ama_96e8120e16724b90b25d42302c2c9603')
    ).rejects.toThrow(
      'Public map not found. The provided ID looks like an internal map ID (ama_...). Use the map public ID from a published map URL.'
    );
  });

  it('throws when bundled grouped-series data shape is invalid', async () => {
    vi.mocked(hasAuthSession).mockResolvedValue(true);
    const mapState = AdvancedMapAnalyticsUrlStateSchema.parse({ mapName: 'Owner map' });

    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      statusText: 'OK',
      text: vi.fn().mockResolvedValue(
        JSON.stringify({
          ok: true,
          data: {
            ...createMockMapDetail(mapState),
            groupedSeriesData: {
              manifest: {
                generated_at: '2026-03-01T10:00:00.000Z',
                format: 'wide_matrix_v2',
                granularity: 'UAT',
                series: [],
              },
              payload: {
                mime: 'text/csv',
                compression: 'none',
                data: 'siruta_code',
              },
              warnings: [],
            },
          },
        })
      ),
    } satisfies Partial<Response>);

    await expect(getAdvancedMapAnalyticsMap('map_123')).rejects.toThrow(
      'Owner map detail response missing grouped-series bundled data.'
    );
  });
});
