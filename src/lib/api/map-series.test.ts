import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/logger', () => ({
  createLogger: vi.fn(() => ({
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    debug: vi.fn(),
  })),
}));


vi.mock('@/config/env', () => ({
  getApiBaseUrl: vi.fn(() => 'https://api.example.com'),
}));

import { createUploadedMapDatasetSeries } from '@/features/advanced-map-analytics/uploaded-map-dataset';
import { createDefaultAdvancedMapAnalyticsSeries } from '@/schemas/advanced-map-analytics';
import { configureBrowserApi } from './request-credentials';
import { API_FETCH_REFERRER_POLICY } from './fetch-options';
import { fetchGroupedSeriesData } from './map-series';

function createSeriesRequest() {
  const series = createDefaultAdvancedMapAnalyticsSeries('line-items-aggregated-yearly');
  if (series.type === 'aggregated-series-calculation' || series.type === 'map-grouped-value-series') {
    throw new Error('Unexpected derived series in test setup');
  }

  return {
    granularity: 'UAT' as const,
    series: [series],
  };
}

function createGroupedData(seriesId: string) {
  return {
    manifest: {
      generated_at: '2026-02-28T10:00:00.000Z',
      format: 'wide_matrix_v1' as const,
      granularity: 'UAT' as const,
      series: [
        {
          series_id: seriesId,
          unit: 'RON',
          defined_value_count: 2,
        },
      ],
    },
    payload: {
      mime: 'text/csv' as const,
      compression: 'none' as const,
      data: `siruta_code,${seriesId}\n1001,10\n1002,null`,
    },
    warnings: [],
  };
}

describe('fetchGroupedSeriesData', () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    configureBrowserApi();
    vi.clearAllMocks();
    vi.stubGlobal('fetch', fetchMock);
  });

  it('applies the exclude-transfers option per series only when it is on (BUD-1WE7)', async () => {
    const plain = createDefaultAdvancedMapAnalyticsSeries('line-items-aggregated-yearly');
    const excluded = {
      ...createDefaultAdvancedMapAnalyticsSeries('line-items-aggregated-yearly'),
      id: 'excluded',
    } as typeof plain;
    (excluded as unknown as { filter: Record<string, unknown> }).filter = {
      ...(plain as unknown as { filter: Record<string, unknown> }).filter,
      exclude_transfers: true,
    };
    const commitments = createDefaultAdvancedMapAnalyticsSeries('commitments-analytics');
    (commitments as unknown as { filter: Record<string, unknown> }).filter = {
      ...(commitments as unknown as { filter: Record<string, unknown> }).filter,
      exclude_transfers: true,
    };
    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      statusText: 'OK',
      text: vi.fn().mockResolvedValue(JSON.stringify({ ok: true, data: createGroupedData(plain.id) })),
    } satisfies Partial<Response>);

    await fetchGroupedSeriesData({ granularity: 'UAT', series: [plain, excluded, commitments] } as never).catch(() => undefined);

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    const body = JSON.parse(String(init.body)) as { series: { filter: Record<string, unknown> }[] };
    expect(body.series[0]!.filter.exclude).toBeUndefined();
    expect(body.series[0]!.filter).not.toHaveProperty('exclude_transfers');
    expect(body.series[1]!.filter.exclude).toEqual({ economic_prefixes: ['51.01', '51.02'] });
    expect(body.series[1]!.filter).not.toHaveProperty('exclude_transfers');
    expect(body.series[2]!.filter.exclude_transfers).toBe(true);
  });

  it('posts public grouped-series data and unwraps the success envelope', async () => {

    const request = createSeriesRequest();
    const groupedData = createGroupedData(request.series[0].id);

    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      statusText: 'OK',
      text: vi.fn().mockResolvedValue(JSON.stringify({ ok: true, data: groupedData })),
    } satisfies Partial<Response>);

    const result = await fetchGroupedSeriesData(request);

    expect(result).toEqual(groupedData);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://api.example.com/api/v1/advanced-map-analytics/grouped-series');
    expect(init.method).toBe('POST');
    expect(init.referrerPolicy).toBe(API_FETCH_REFERRER_POLICY);

    expect(init.headers).toEqual(
      expect.objectContaining({
        'Content-Type': 'application/json',
      })
    );

    const body = JSON.parse(String(init.body)) as {
      granularity: string;
      series: unknown[];
      payload: { format: string; compression: string };
    };

    expect(body.granularity).toBe('UAT');
    expect(body.series).toHaveLength(1);
    expect(body.payload).toEqual({
      format: 'csv_wide_matrix_v1',
      compression: 'none',
    });
  });

  it('posts grouped-series request without auth when token is missing', async () => {

    const request = createSeriesRequest();
    const groupedData = createGroupedData(request.series[0].id);

    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      statusText: 'OK',
      text: vi.fn().mockResolvedValue(JSON.stringify({ ok: true, data: groupedData })),
    } satisfies Partial<Response>);

    const result = await fetchGroupedSeriesData(request);

    expect(result).toEqual(groupedData);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(init.headers).toEqual(
      expect.objectContaining({
        'Content-Type': 'application/json',
      })
    );
    expect(init.headers).not.toEqual(
      expect.objectContaining({
        Authorization: expect.any(String),
      })
    );
  });

  it('uses the owner token for private dataset IDs and reads public IDs immediately', async () => {
    const getBearer = vi.fn(async () => 'owner-token');
    configureBrowserApi({ getBearer });
    const dataset = { title: 'Population', description: 'Uploaded dataset', unit: 'inhabitants' };
    const published = createUploadedMapDatasetSeries(dataset, { source: 'public', datasetPublicId: '2dd2fc76-8481-4706-a8f4-39d8f4d37f77' });
    const owned = createUploadedMapDatasetSeries(dataset, { source: 'owner', datasetId: '8d2f8f2b-f8d9-4a9f-86e1-5c4fb4f0b68b' });
    const data = createGroupedData(published.id);
    fetchMock.mockImplementation(async () => Response.json({ ok: true, data }));
    await fetchGroupedSeriesData({ granularity: 'UAT', series: [published] });
    expect(getBearer).not.toHaveBeenCalled();
    await fetchGroupedSeriesData({ granularity: 'UAT', series: [owned] });
    expect(getBearer).toHaveBeenCalledOnce();
    expect(fetchMock.mock.calls.map(([, init]) => new Headers(init.headers).get('authorization'))).toEqual([null, 'Bearer owner-token']);
  });

  it('maps 401 and 403 responses to explicit authz messages', async () => {

    fetchMock.mockResolvedValueOnce({
      ok: false,
      status: 401,
      statusText: 'Unauthorized',
      text: vi.fn().mockResolvedValue(JSON.stringify({ ok: false, error: 'UnauthorizedError' })),
    } satisfies Partial<Response>);

    await expect(fetchGroupedSeriesData(createSeriesRequest())).rejects.toThrow(
      'Sign in required for advanced map analytics data.'
    );

    fetchMock.mockResolvedValueOnce({
      ok: false,
      status: 403,
      statusText: 'Forbidden',
      text: vi.fn().mockResolvedValue(JSON.stringify({ ok: false, error: 'ForbiddenError' })),
    } satisfies Partial<Response>);

    await expect(fetchGroupedSeriesData(createSeriesRequest())).rejects.toThrow(
      'Your account is not allowlisted for advanced map analytics access.'
    );
  });

  it('includes server message for non-auth HTTP failures', async () => {

    fetchMock.mockResolvedValue({
      ok: false,
      status: 500,
      statusText: 'Internal Server Error',
      text: vi
        .fn()
        .mockResolvedValue(JSON.stringify({ ok: false, error: 'ProviderError', message: 'DB down' })),
    } satisfies Partial<Response>);

    await expect(fetchGroupedSeriesData(createSeriesRequest())).rejects.toThrow(
      'Advanced map analytics grouped-series request failed: DB down'
    );
  });

  it('fails when server returns invalid grouped-series payload shape', async () => {

    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      statusText: 'OK',
      text: vi
        .fn()
        .mockResolvedValue(
          JSON.stringify({
            ok: true,
            data: {
              manifest: {
                generated_at: '2026-02-28T10:00:00.000Z',
                format: 'wide_matrix_v2',
                granularity: 'UAT',
                series: [],
              },
              payload: {
                mime: 'text/csv',
                compression: 'none',
                data: 'siruta_code',
              },
            },
          })
        ),
    } satisfies Partial<Response>);

    await expect(fetchGroupedSeriesData(createSeriesRequest())).rejects.toThrow(
      'Advanced map analytics grouped-series API returned invalid data'
    );
  });
});
