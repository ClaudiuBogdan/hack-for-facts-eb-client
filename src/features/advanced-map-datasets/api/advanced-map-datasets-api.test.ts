import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const hasAuthSessionMock = vi.fn();
const getApiBaseUrlMock = vi.fn();

vi.mock('@/config/env', async () => {
  return {
    getApiBaseUrl: getApiBaseUrlMock,
  };
});

vi.mock('@/lib/auth', async () => {
  return {
    hasAuthSession: hasAuthSessionMock,
  };
});

describe('advanced map datasets api', () => {
  beforeEach(() => {
    vi.resetModules();
    hasAuthSessionMock.mockReset();
    getApiBaseUrlMock.mockReset();
    hasAuthSessionMock.mockResolvedValue(true);
    getApiBaseUrlMock.mockReturnValue('https://example.test');
  });

  it('serializes create requests against the JSON dataset endpoint', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      text: vi.fn().mockResolvedValue(
        JSON.stringify({
          ok: true,
          data: {
            id: 'dataset-1',
            publicId: 'public-1',
            userId: 'user-1',
            title: 'Test dataset',
            description: null,
            markdown: null,
            unit: 'lei',
            visibility: 'private',
            rowCount: 1,
            replacedAt: null,
            createdAt: '2026-04-09T10:00:00.000Z',
            updatedAt: '2026-04-09T10:00:00.000Z',
            rows: [{ sirutaCode: '12345', valueNumber: '10', valueJson: null }],
          },
        })
      ),
    });
    vi.stubGlobal('fetch', fetchMock);

    const { createAdvancedMapDataset } = await import('./advanced-map-datasets-api');

    const result = await createAdvancedMapDataset({
      title: 'Test dataset',
      unit: 'lei',
      rows: [
        { sirutaCode: '12345', valueNumber: 10 },
        { sirutaCode: '', valueNumber: 100 },
      ],
    });

    expect(result.id).toBe('dataset-1');
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(init.method).toBe('POST');
    expect(init.headers).toMatchObject({ 'Content-Type': 'application/json' });
    expect(init.body).toBe(
      JSON.stringify({
        title: 'Test dataset',
        unit: 'lei',
        rows: [{ sirutaCode: '12345', valueNumber: '10', valueJson: null }],
      })
    );
  });

  it('preserves explicit null unit when patching metadata', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      text: vi.fn().mockResolvedValue(
        JSON.stringify({
          ok: true,
          data: {
            id: 'dataset-1',
            publicId: 'public-1',
            userId: 'user-1',
            title: 'Test dataset',
            description: null,
            markdown: null,
            unit: null,
            visibility: 'private',
            rowCount: 1,
            replacedAt: null,
            createdAt: '2026-04-09T10:00:00.000Z',
            updatedAt: '2026-04-09T10:00:00.000Z',
            rows: [{ sirutaCode: '12345', valueNumber: '10', valueJson: null }],
          },
        })
      ),
    });
    vi.stubGlobal('fetch', fetchMock);

    const { updateAdvancedMapDatasetMetadata } = await import('./advanced-map-datasets-api');

    await updateAdvancedMapDatasetMetadata('dataset-1', {
      unit: null,
    });

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(init.method).toBe('PATCH');
    expect(init.body).toBe(JSON.stringify({ unit: null }));
  });

  it('keeps the HTTP status of an error body without the API envelope (a Fastify validation 400)', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      status: 400,
      text: vi.fn().mockResolvedValue(
        JSON.stringify({
          statusCode: 400,
          code: 'FST_ERR_VALIDATION',
          error: 'Bad Request',
          message: 'params/id must match format "uuid"',
        })
      ),
    });
    vi.stubGlobal('fetch', fetchMock);

    const { getAdvancedMapDataset, AdvancedMapDatasetsApiError } = await import('./advanced-map-datasets-api');

    const failure = await getAdvancedMapDataset('nope').catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(AdvancedMapDatasetsApiError);
    expect(failure).toMatchObject({ status: 400, code: 'FST_ERR_VALIDATION', message: 'params/id must match format "uuid"' });
    expect((failure as { type?: string }).type).toBeUndefined();
  });

  it('keeps the envelope error identifier as the error type (the server refusal to go private)', async () => {
    const body = {
      ok: false,
      error: 'DatasetInUseError',
      message: 'Dataset is referenced by public maps and cannot be made private',
    };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 400, text: vi.fn().mockResolvedValue(JSON.stringify(body)) }));

    const { updateAdvancedMapDatasetMetadata } = await import('./advanced-map-datasets-api');

    const failure = await updateAdvancedMapDatasetMetadata('d1', { visibility: 'private' }).catch((error: unknown) => error);
    expect(failure).toMatchObject({ status: 400, type: 'DatasetInUseError', message: body.message });
    expect((failure as { details?: unknown }).details).toBeUndefined();
  });

  it('does not take a sentence in the envelope error for a type', async () => {
    const body = { ok: false, error: 'Something went wrong' };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 500, text: vi.fn().mockResolvedValue(JSON.stringify(body)) }));

    const { getAdvancedMapDataset } = await import('./advanced-map-datasets-api');

    const failure = await getAdvancedMapDataset('d1').catch((error: unknown) => error);
    expect(failure).toMatchObject({ status: 500 });
    expect((failure as { type?: string }).type).toBeUndefined();
  });

  describe('prepared delete', () => {
    afterEach(async () => {
      const { configureBrowserApi } = await import('@/lib/api/request-credentials');
      const { resetAuthStoreForTests } = await import('@/lib/auth/auth-store');
      configureBrowserApi(undefined);
      resetAuthStoreForTests();
    });

    async function signedIn() {
      const { configureBrowserApi } = await import('@/lib/api/request-credentials');
      const { authStore } = await import('@/lib/auth/auth-store');
      configureBrowserApi({ getBearer: async () => 'token' });
      authStore.publishClerk({ isLoaded: true, isSignedIn: true, user: { id: 'u1' } }, { signOut: async () => {} });
    }

    it('sends a keepalive DELETE to the dataset with the bearer', async () => {
      await signedIn();
      const fetchMock = vi.fn().mockResolvedValue(new Response('{"ok":true}'));
      vi.stubGlobal('fetch', fetchMock);

      const { prepareAdvancedMapDatasetDelete } = await import('./advanced-map-datasets-api');
      const prepared = await prepareAdvancedMapDatasetDelete('d/1');
      await prepared.send();

      const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(url).toBe('https://example.test/api/v1/advanced-map-datasets/d%2F1');
      expect(init).toMatchObject({ method: 'DELETE', keepalive: true });
      expect(new Headers(init.headers).get('authorization')).toBe('Bearer token');
    });

    it('rejects with the in-use refusal, its type and its map ids, never the maps’ titles', async () => {
      await signedIn();
      const body = {
        ok: false,
        error: 'DatasetInUseError',
        message: 'Dataset is still referenced by existing maps',
        details: {
          referencingMaps: [
            { mapId: 'm1', title: 'Harta altcuiva', snapshotId: 's2' },
            { mapId: 'm1', title: 'Harta altcuiva', snapshotId: 's1' },
            { title: 'Fără id' },
            { mapId: 'm2', title: 'Altă hartă privată', snapshotId: 's3' },
          ],
        },
      };
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status: 400 })));

      const { prepareAdvancedMapDatasetDelete, AdvancedMapDatasetsApiError } = await import('./advanced-map-datasets-api');
      const prepared = await prepareAdvancedMapDatasetDelete('d1');
      const failure = await prepared.send().catch((error: unknown) => error);

      expect(failure).toBeInstanceOf(AdvancedMapDatasetsApiError);
      expect(failure).toMatchObject({ status: 400, type: 'DatasetInUseError' });
      expect((failure as { details?: unknown }).details).toEqual({
        referencingMaps: [{ mapId: 'm1' }, { mapId: 'm1' }, { mapId: 'm2' }],
      });
      const serialized = JSON.stringify(failure) + JSON.stringify(Object.entries(failure as object));
      expect(serialized).not.toContain('Harta altcuiva');
      expect(serialized).not.toContain('Altă hartă privată');
      expect(serialized).not.toContain('snapshotId');
    });

    it('keeps the details of other refusals as they are', async () => {
      const details = { field: 'title', reason: 'too long' };
      vi.stubGlobal(
        'fetch',
        vi.fn().mockResolvedValue({
          ok: false,
          status: 400,
          text: vi.fn().mockResolvedValue(JSON.stringify({ ok: false, error: 'InvalidInputError', message: 'bad', details })),
        })
      );

      const { updateAdvancedMapDatasetMetadata } = await import('./advanced-map-datasets-api');
      const failure = await updateAdvancedMapDatasetMetadata('d1', { title: 'x' }).catch((error: unknown) => error);
      expect(failure).toMatchObject({ status: 400, type: 'InvalidInputError', details });
    });
  });
});
