import { describe, expect, it, vi, beforeEach } from 'vitest';
import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';

import { useAdvancedMapAnalyticsSeriesData, advancedMapAnalyticsSeriesDataQueryOptions } from '@/hooks/useAdvancedMapAnalyticsSeriesData';
import {
  GeoJsonDatasetSeriesConfigurationSchema,
  createDefaultAdvancedMapAnalyticsSeries,
  createDefaultAdvancedMapAnalyticsStatsValueFilterRule,
  createDefaultAdvancedMapAnalyticsValueFilterRule,
  type MapGroupWorkspace,
} from '@/schemas/advanced-map-analytics';
import { getRemoteGroupedSeriesHash } from '@/lib/map-series/grouped-series-request';
import { serializeGroupedSeriesWideMatrixCsv } from '@/lib/map-series/csv';
import { MapSeriesRequestError } from '@/lib/api/map-series';

const fetchGroupedSeriesDataMock = vi.hoisted(() => vi.fn());

vi.mock('@/lib/api/map-series', async (importOriginal) => ({
  ...await importOriginal<typeof import('@/lib/api/map-series')>(),
  fetchGroupedSeriesData: fetchGroupedSeriesDataMock,
}));

function createWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  });

  return function Wrapper({ children }: Readonly<{ children: React.ReactNode }>) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
  };
}

function makeGroupedResponse(input: {
  series: Array<{ id: string; unit?: string }>;
  rows: Array<{ series_id: string; siruta_code: string; value: number }>;
}) {
  const seriesOrder = input.series.map((series) => series.id);

  return {
    manifest: {
      generated_at: new Date().toISOString(),
      format: 'wide_matrix_v1' as const,
      granularity: 'UAT' as const,
      series: input.series.map((series) => ({
        series_id: series.id,
        unit: series.unit,
        defined_value_count: input.rows.filter((row) => row.series_id === series.id).length,
      })),
    },
    payload: {
      mime: 'text/csv' as const,
      compression: 'none' as const,
      data: serializeGroupedSeriesWideMatrixCsv(input.rows.map(row => ({ ...row, value: String(row.value) })), seriesOrder),
    },
    warnings: [],
  };
}

describe('useAdvancedMapAnalyticsSeriesData', () => {
  beforeEach(() => {
    fetchGroupedSeriesDataMock.mockReset();
  });

  it('is loading while a read waits for the network, but not a map that needs no read', async () => {
    onlineManager.setOnline(false);
    try {
      const read = renderHook(() => useAdvancedMapAnalyticsSeriesData({
        series: [createDefaultAdvancedMapAnalyticsSeries('line-items-aggregated-yearly')], defaultCurrency: 'RON', defaultInflationAdjusted: false,
      }), { wrapper: createWrapper() });
      const local = renderHook(() => useAdvancedMapAnalyticsSeriesData({ series: [], defaultCurrency: 'RON', defaultInflationAdjusted: false }), { wrapper: createWrapper() });

      expect(read.result.current.isLoading).toBe(true);
      expect(local.result.current.isLoading).toBe(false);
      expect(fetchGroupedSeriesDataMock).not.toHaveBeenCalled();
    } finally {
      onlineManager.setOnline(true);
    }
  });

  it('stays loading while a started read goes on, also when its reader is switched off', async () => {
    fetchGroupedSeriesDataMock.mockReturnValue(new Promise(() => {}));
    const series = [createDefaultAdvancedMapAnalyticsSeries('line-items-aggregated-yearly')];
    const { result, rerender } = renderHook(
      ({ enabled }) => useAdvancedMapAnalyticsSeriesData({ series, enabled, defaultCurrency: 'RON', defaultInflationAdjusted: false }),
      { wrapper: createWrapper(), initialProps: { enabled: true } },
    );
    await waitFor(() => expect(fetchGroupedSeriesDataMock).toHaveBeenCalled());
    rerender({ enabled: false });
    expect(result.current.isLoading).toBe(true);
  });

  it('keeps query cache stable when only activeSeriesId changes', async () => {
    const baseSeries = createDefaultAdvancedMapAnalyticsSeries('line-items-aggregated-yearly');
    const secondSeries = createDefaultAdvancedMapAnalyticsSeries('line-items-aggregated-yearly');

    fetchGroupedSeriesDataMock.mockResolvedValue(
      makeGroupedResponse({
        series: [
          { id: baseSeries.id, unit: 'RON' },
          { id: secondSeries.id, unit: 'RON' },
        ],
        rows: [
          { series_id: baseSeries.id, siruta_code: '1001', value: 10 },
          { series_id: secondSeries.id, siruta_code: '1001', value: 20 },
        ],
      })
    );

    const wrapper = createWrapper();

    const { result, rerender } = renderHook(
      ({ activeSeriesId }) =>
        useAdvancedMapAnalyticsSeriesData({
          series: [baseSeries, secondSeries],
          activeSeriesId,
          defaultCurrency: 'RON',
          defaultInflationAdjusted: false,
        }),
      {
        wrapper,
        initialProps: { activeSeriesId: baseSeries.id },
      }
    );

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    expect(fetchGroupedSeriesDataMock).toHaveBeenCalledTimes(1);
    expect(result.current.activeSeriesId).toBe(baseSeries.id);

    rerender({ activeSeriesId: secondSeries.id });

    await waitFor(() => {
      expect(result.current.activeSeriesId).toBe(secondSeries.id);
    });

    expect(fetchGroupedSeriesDataMock).toHaveBeenCalledTimes(1);
  });

  it('uses bundled grouped-series data when bundled hash matches current series hash', async () => {
    const baseSeries = createDefaultAdvancedMapAnalyticsSeries('line-items-aggregated-yearly');
    const bundledData = makeGroupedResponse({
      series: [{ id: baseSeries.id, unit: 'RON' }],
      rows: [{ series_id: baseSeries.id, siruta_code: '1001', value: 10 }],
    });

    const wrapper = createWrapper();
    const { result } = renderHook(
      () =>
        useAdvancedMapAnalyticsSeriesData({
          series: [baseSeries],
          activeSeriesId: baseSeries.id,
          defaultCurrency: 'RON',
          defaultInflationAdjusted: false,
          bundledGroupedSeriesData: bundledData,
          bundledRemoteBaseSeriesHash: getRemoteGroupedSeriesHash([baseSeries]),
        }),
      { wrapper }
    );

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    expect(fetchGroupedSeriesDataMock).not.toHaveBeenCalled();
    expect(result.current.valuesBySeriesId.get(baseSeries.id)?.get('1001')).toBe("10");
  });

  it('replaces snapshots without allowing a live observer to overwrite them', async () => {
    const series = createDefaultAdvancedMapAnalyticsSeries('line-items-aggregated-yearly');
    const response = (value: number) => makeGroupedResponse({
      series: [{ id: series.id }],
      rows: [{ series_id: series.id, siruta_code: '1001', value }],
    });
    const common = { series: [series], defaultCurrency: 'RON' as const, defaultInflationAdjusted: false };
    const wrapper = createWrapper();
    const snapshot = renderHook(({ value }) => useAdvancedMapAnalyticsSeriesData({
      ...common,
      bundledGroupedSeriesData: response(value),
      bundledRemoteBaseSeriesHash: getRemoteGroupedSeriesHash([series]),
    }), { wrapper, initialProps: { value: 10 } });
    expect(snapshot.result.current.valuesBySeriesId.get(series.id)?.get('1001')).toBe('10');
    snapshot.rerender({ value: 20 });
    expect(snapshot.result.current.valuesBySeriesId.get(series.id)?.get('1001')).toBe('20');
    fetchGroupedSeriesDataMock.mockResolvedValue(response(30));
    const live = renderHook(() => useAdvancedMapAnalyticsSeriesData(common), { wrapper });
    await waitFor(() => expect(live.result.current.valuesBySeriesId.get(series.id)?.get('1001')).toBe('30'));
    expect(snapshot.result.current.valuesBySeriesId.get(series.id)?.get('1001')).toBe('20');
  });

  it('ignores malformed saved bundles and reads validated live data', async () => {
    const series = createDefaultAdvancedMapAnalyticsSeries('line-items-aggregated-yearly');
    const response = makeGroupedResponse({ series: [{ id: series.id }], rows: [{ series_id: series.id, siruta_code: '1001', value: 30 }] });
    fetchGroupedSeriesDataMock.mockResolvedValue(response);
    const { result } = renderHook(() => useAdvancedMapAnalyticsSeriesData({
      series: [series], defaultCurrency: 'RON', defaultInflationAdjusted: false,
      bundledGroupedSeriesData: { ...response, payload: undefined } as unknown as typeof response,
      bundledRemoteBaseSeriesHash: getRemoteGroupedSeriesHash([series]),
    }), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.valuesBySeriesId.get(series.id)?.get('1001')).toBe('30'));
  });

  it('falls back to grouped-series endpoint when bundled hash does not match current series hash', async () => {
    const baseSeries = createDefaultAdvancedMapAnalyticsSeries('line-items-aggregated-yearly');
    const bundledData = makeGroupedResponse({
      series: [{ id: baseSeries.id, unit: 'RON' }],
      rows: [{ series_id: baseSeries.id, siruta_code: '1001', value: 10 }],
    });

    fetchGroupedSeriesDataMock.mockResolvedValueOnce(
      makeGroupedResponse({
        series: [{ id: baseSeries.id, unit: 'RON' }],
        rows: [{ series_id: baseSeries.id, siruta_code: '1001', value: 30 }],
      })
    );

    const wrapper = createWrapper();
    const { result } = renderHook(
      () =>
        useAdvancedMapAnalyticsSeriesData({
          series: [baseSeries],
          activeSeriesId: baseSeries.id,
          defaultCurrency: 'RON',
          defaultInflationAdjusted: false,
          bundledGroupedSeriesData: bundledData,
          bundledRemoteBaseSeriesHash: 'different_hash',
        }),
      { wrapper }
    );

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    expect(fetchGroupedSeriesDataMock).toHaveBeenCalledTimes(1);
    expect(result.current.valuesBySeriesId.get(baseSeries.id)?.get('1001')).toBe("30");
  });

  it('does not inject viewer default currency or inflation flags into remote fetch payload', async () => {
    const baseSeries = createDefaultAdvancedMapAnalyticsSeries('line-items-aggregated-yearly');
    if (baseSeries.type !== 'line-items-aggregated-yearly') {
      throw new Error('Unexpected series type in test setup');
    }
    delete baseSeries.filter.currency;
    delete baseSeries.filter.inflation_adjusted;

    fetchGroupedSeriesDataMock.mockResolvedValueOnce(
      makeGroupedResponse({
        series: [{ id: baseSeries.id, unit: 'RON' }],
        rows: [{ series_id: baseSeries.id, siruta_code: '1001', value: 10 }],
      })
    );

    const wrapper = createWrapper();
    const { result } = renderHook(
      () =>
        useAdvancedMapAnalyticsSeriesData({
          series: [baseSeries],
          activeSeriesId: baseSeries.id,
          defaultCurrency: 'USD',
          defaultInflationAdjusted: true,
        }),
      { wrapper }
    );

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    expect(fetchGroupedSeriesDataMock).toHaveBeenCalledTimes(1);
    const request = fetchGroupedSeriesDataMock.mock.calls[0]?.[0];
    expect(request?.series[0]?.filter?.currency).toBeUndefined();
    expect(request?.series[0]?.filter?.inflation_adjusted).toBeUndefined();
  });

  it('keeps query cache stable when base series order changes', async () => {
    const baseSeries = createDefaultAdvancedMapAnalyticsSeries('line-items-aggregated-yearly');
    const secondSeries = createDefaultAdvancedMapAnalyticsSeries('line-items-aggregated-yearly');

    fetchGroupedSeriesDataMock.mockResolvedValue(
      makeGroupedResponse({
        series: [
          { id: baseSeries.id, unit: 'RON' },
          { id: secondSeries.id, unit: 'RON' },
        ],
        rows: [
          { series_id: baseSeries.id, siruta_code: '1001', value: 10 },
          { series_id: secondSeries.id, siruta_code: '1001', value: 20 },
        ],
      })
    );

    const wrapper = createWrapper();

    const { result, rerender } = renderHook(
      ({ series }) =>
        useAdvancedMapAnalyticsSeriesData({
          series,
          activeSeriesId: baseSeries.id,
          defaultCurrency: 'RON',
          defaultInflationAdjusted: false,
        }),
      {
        wrapper,
        initialProps: { series: [baseSeries, secondSeries] },
      }
    );

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    expect(fetchGroupedSeriesDataMock).toHaveBeenCalledTimes(1);

    rerender({ series: [secondSeries, baseSeries] });

    await waitFor(() => {
      expect(result.current.isFetching).toBe(false);
    });

    expect(fetchGroupedSeriesDataMock).toHaveBeenCalledTimes(1);
  });

  it('does not fetch when hook is disabled', async () => {
    const baseSeries = createDefaultAdvancedMapAnalyticsSeries('line-items-aggregated-yearly');

    fetchGroupedSeriesDataMock.mockResolvedValue(
      makeGroupedResponse({
        series: [{ id: baseSeries.id, unit: 'RON' }],
        rows: [{ series_id: baseSeries.id, siruta_code: '1001', value: 10 }],
      })
    );

    const wrapper = createWrapper();
    const { result } = renderHook(
      () =>
        useAdvancedMapAnalyticsSeriesData({
          series: [baseSeries],
          activeSeriesId: baseSeries.id,
          defaultCurrency: 'RON',
          defaultInflationAdjusted: false,
          enabled: false,
        }),
      { wrapper }
    );

    await waitFor(() => {
      expect(result.current.isFetching).toBe(false);
    });

    expect(fetchGroupedSeriesDataMock).not.toHaveBeenCalled();
  });

  it('fetches once after being re-enabled', async () => {
    const baseSeries = createDefaultAdvancedMapAnalyticsSeries('line-items-aggregated-yearly');

    fetchGroupedSeriesDataMock.mockResolvedValue(
      makeGroupedResponse({
        series: [{ id: baseSeries.id, unit: 'RON' }],
        rows: [{ series_id: baseSeries.id, siruta_code: '1001', value: 10 }],
      })
    );

    const wrapper = createWrapper();
    const { rerender, result } = renderHook(
      ({ enabled }) =>
        useAdvancedMapAnalyticsSeriesData({
          series: [baseSeries],
          activeSeriesId: baseSeries.id,
          defaultCurrency: 'RON',
          defaultInflationAdjusted: false,
          enabled,
        }),
      {
        wrapper,
        initialProps: { enabled: false },
      }
    );

    await waitFor(() => {
      expect(result.current.isFetching).toBe(false);
    });

    expect(fetchGroupedSeriesDataMock).not.toHaveBeenCalled();

    rerender({ enabled: true });

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    expect(fetchGroupedSeriesDataMock).toHaveBeenCalledTimes(1);
  });

  it('loads INS series values and units from grouped-series payload', async () => {
    const baseSeries = createDefaultAdvancedMapAnalyticsSeries('line-items-aggregated-yearly');
    const insSeries = createDefaultAdvancedMapAnalyticsSeries('ins-series');

    fetchGroupedSeriesDataMock.mockResolvedValueOnce({
      ...makeGroupedResponse({
        series: [
          { id: baseSeries.id, unit: 'RON' },
          { id: insSeries.id, unit: 'pers.' },
        ],
        rows: [
          { series_id: baseSeries.id, siruta_code: '1001', value: 10 },
          { series_id: insSeries.id, siruta_code: '1001', value: 25 },
          { series_id: insSeries.id, siruta_code: '1002', value: 30 },
        ],
      }),
      warnings: [
        {
          type: 'missing_population',
          message: 'Per-capita value is undefined because population is missing',
          seriesId: baseSeries.id,
        },
      ],
    });

    const wrapper = createWrapper();
    const { result } = renderHook(
      () =>
        useAdvancedMapAnalyticsSeriesData({
          series: [baseSeries, insSeries],
          activeSeriesId: insSeries.id,
          defaultCurrency: 'RON',
          defaultInflationAdjusted: false,
        }),
      { wrapper }
    );

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    expect(fetchGroupedSeriesDataMock).toHaveBeenCalledTimes(1);
    expect(result.current.valuesBySeriesId.get(insSeries.id)?.get('1001')).toBe("25");
    expect(result.current.unitsBySeriesId.get(insSeries.id)).toBe('pers.');
    expect(
      result.current.warnings.some((warning) => warning.type === 'missing_population')
    ).toBe(true);
  });

  describe('a series the API refuses', () => {
    const workspace: MapGroupWorkspace = { id: 'ws', key: 'custom', label: 'Zone', groups: [{ id: 'g1', label: 'One', memberSirutaCodes: ['1001', '1002'] }] };
    const onRefused = { seriesRef: { mode: 'series' as const, seriesId: 'refused' } };
    const readMap = async (params: Pick<Parameters<typeof useAdvancedMapAnalyticsSeriesData>[0], 'valueFilterRules' | 'activeGroupWorkspaceId' | 'activeSeriesId'>) => {
      const series = [
        { ...createDefaultAdvancedMapAnalyticsSeries('line-items-aggregated-yearly'), id: 'money' },
        { ...createDefaultAdvancedMapAnalyticsSeries('ins-series'), id: 'refused' },
        { ...createDefaultAdvancedMapAnalyticsSeries('map-grouped-value-series'), id: 'grouped', sourceSeriesId: 'refused', groupWorkspaceId: 'ws', aggregation: 'sum' as const },
        { ...createDefaultAdvancedMapAnalyticsSeries('aggregated-series-calculation'), id: 'calculated', calculation: { op: 'sum' as const, args: ['money', 'refused'] } },
      ] as Parameters<typeof useAdvancedMapAnalyticsSeriesData>[0]['series'];
      fetchGroupedSeriesDataMock.mockResolvedValue({
        ...makeGroupedResponse({
          series: [{ id: 'money', unit: 'RON' }, { id: 'refused' }],
          rows: [{ series_id: 'money', siruta_code: '1001', value: 10 }, { series_id: 'money', siruta_code: '1002', value: 20 }, { series_id: 'money', siruta_code: '1003', value: 30 }],
        }),
        warnings: [{ type: 'INS_MAP_SELECTION_REFUSED', seriesId: 'refused', message: 'The INS selection is refused.' }],
      });
      const { result } = renderHook(
        () => useAdvancedMapAnalyticsSeriesData({ series, groupWorkspaces: [workspace], defaultCurrency: 'RON', defaultInflationAdjusted: false, ...params }),
        { wrapper: createWrapper() },
      );
      await waitFor(() => expect(result.current.isLoading).toBe(false));
      return result.current;
    };

    it('has no value, nor have those made from it, and is the only warning about them', async () => {
      const data = await readMap({ activeSeriesId: 'calculated' });
      expect(data.error).toBeNull();
      expect([...data.refusedSeriesIds]).toEqual(['refused', 'grouped', 'calculated']);
      for (const id of data.refusedSeriesIds) {
        expect([...data.valuesBySeriesId.get(id)!.values()].filter((value) => value !== undefined), id).toEqual([]);
      }
      expect(data.warnings.map(({ type }) => type)).toEqual(['INS_MAP_SELECTION_REFUSED']);
    });

    it.each([true, false])('says it once for a budget series per inhabitant too, whose groups come without values, and only when the API does (%s)', async (refused) => {
      const source = { ...createDefaultAdvancedMapAnalyticsSeries('line-items-aggregated-yearly'), id: 'refused' } as Extract<Parameters<typeof useAdvancedMapAnalyticsSeriesData>[0]['series'][number], { type: 'line-items-aggregated-yearly' }>;
      source.filter = { ...source.filter, normalization: 'per_capita', show_period_growth: true };
      const series = [source, { ...createDefaultAdvancedMapAnalyticsSeries('map-grouped-value-series'), id: 'grouped', sourceSeriesId: 'refused', groupWorkspaceId: 'ws', aggregation: 'sum' as const }] as Parameters<typeof useAdvancedMapAnalyticsSeriesData>[0]['series'];
      fetchGroupedSeriesDataMock.mockResolvedValue({
        ...makeGroupedResponse({ series: [{ id: 'refused' }], rows: [] }),
        groupValues: [{ memberTerritoryCodes: ['1001', '1002'], groupWorkspaceId: 'ws', groupId: 'g1', sourceSeriesId: 'refused', value: null, unit: '', missingYears: [], unavailableReason: 'source_unavailable_member' }],
        warnings: refused ? [{ type: 'BUDGET_MAP_SELECTION_REFUSED', seriesId: 'refused', message: 'The budget selection is refused.', details: { reason: 'show_period_growth' } }] : [],
      });
      const { result } = renderHook(
        () => useAdvancedMapAnalyticsSeriesData({ series, groupWorkspaces: [workspace], activeGroupWorkspaceId: 'ws', activeSeriesId: 'grouped', defaultCurrency: 'RON', defaultInflationAdjusted: false }),
        { wrapper: createWrapper() },
      );
      await waitFor(() => expect(result.current.isLoading).toBe(false));
      expect(result.current.error).toBeNull();
      expect([...result.current.refusedSeriesIds]).toEqual(refused ? ['refused', 'grouped'] : []);
      expect(result.current.warnings.map(({ type }) => type)).toEqual([refused ? 'BUDGET_MAP_SELECTION_REFUSED' : 'missing_population']);
      expect([...result.current.valuesBySeriesId.get('grouped')!.values()]).toEqual([undefined]);
    });

    it.each([
      ['a value', { ...createDefaultAdvancedMapAnalyticsValueFilterRule(), ...onRefused }, 'money', 'value_filter_missing_series'],
      ['a rank', { ...createDefaultAdvancedMapAnalyticsStatsValueFilterRule('rank'), ...onRefused }, 'money', 'value_filter_missing_series'],
      ['the series shown', { ...createDefaultAdvancedMapAnalyticsValueFilterRule(), seriesRef: { mode: 'active' as const } }, 'refused', 'value_filter_missing_active_series'],
    ])('leaves out a filter on it by %s, with and without groups, and keeps the other series whole', async (_label, rule, activeSeriesId, warningType) => {
      for (const activeGroupWorkspaceId of [undefined, 'ws']) {
        const data = await readMap({ activeSeriesId, activeGroupWorkspaceId, valueFilterRules: [rule] });
        expect([...data.valuesBySeriesId.get('money')!.values()]).toEqual(['10', '20', '30']);
        const types = data.warnings.map(({ type }) => type);
        expect(types).toContain(warningType);
        expect(types).not.toContain('value_filter_no_matches');
      }
    });
  });


  it('keeps INS unit override when manifest unit is missing', async () => {
    const insSeries = createDefaultAdvancedMapAnalyticsSeries('ins-series');
    if (insSeries.type !== 'ins-series') {
      throw new Error('Unexpected series type in test setup');
    }
    insSeries.unit = 'pers.';

    fetchGroupedSeriesDataMock.mockResolvedValueOnce(
      makeGroupedResponse({
        series: [{ id: insSeries.id }],
        rows: [{ series_id: insSeries.id, siruta_code: '1001', value: 25 }],
      })
    );

    const wrapper = createWrapper();
    const { result } = renderHook(
      () =>
        useAdvancedMapAnalyticsSeriesData({
          series: [insSeries],
          activeSeriesId: insSeries.id,
          defaultCurrency: 'RON',
          defaultInflationAdjusted: false,
        }),
      { wrapper }
    );

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    expect(result.current.unitsBySeriesId.get(insSeries.id)).toBe('pers.');
  });

  it('does not use implicit RON as INS fallback unit when manifest unit is missing', async () => {
    const insSeries = createDefaultAdvancedMapAnalyticsSeries('ins-series');
    if (insSeries.type !== 'ins-series') {
      throw new Error('Unexpected series type in test setup');
    }
    insSeries.unit = 'RON';

    fetchGroupedSeriesDataMock.mockResolvedValueOnce(
      makeGroupedResponse({
        series: [{ id: insSeries.id }],
        rows: [{ series_id: insSeries.id, siruta_code: '1001', value: 25 }],
      })
    );

    const wrapper = createWrapper();
    const { result } = renderHook(
      () =>
        useAdvancedMapAnalyticsSeriesData({
          series: [insSeries],
          activeSeriesId: insSeries.id,
          defaultCurrency: 'RON',
          defaultInflationAdjusted: false,
        }),
      { wrapper }
    );

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    expect(result.current.unitsBySeriesId.get(insSeries.id)).toBeUndefined();
  });

  it('loads local geojson dataset vectors without remote fetch rows', async () => {
    const geojsonSeries = GeoJsonDatasetSeriesConfigurationSchema.parse({type: 'geojson-dataset-series'});
    if (geojsonSeries.type !== 'geojson-dataset-series') {
      throw new Error('Unexpected series type in test setup');
    }

    const wrapper = createWrapper();
    const { result } = renderHook(
      () =>
        useAdvancedMapAnalyticsSeriesData({
          series: [geojsonSeries],
          activeSeriesId: geojsonSeries.id,
          defaultCurrency: 'RON',
          defaultInflationAdjusted: false,
          localValuesBySeriesId: new Map([
            [
              geojsonSeries.id,
              new Map<string, string | undefined>([
                ['1001', "5400"],
                ['1002', "2100"],
              ]),
            ],
          ]),
          localUnitsBySeriesId: new Map([[geojsonSeries.id, 'inhabitants']]),
        }),
      { wrapper }
    );

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    expect(fetchGroupedSeriesDataMock).not.toHaveBeenCalled();
    expect(result.current.valuesBySeriesId.get(geojsonSeries.id)?.get('1001')).toBe("5400");
    expect(result.current.unitsBySeriesId.get(geojsonSeries.id)).toBe('inhabitants');
  });

  it('excludes geojson dataset series from grouped-series API payload', async () => {
    const executionSeries = createDefaultAdvancedMapAnalyticsSeries('line-items-aggregated-yearly');
    const geojsonSeries = GeoJsonDatasetSeriesConfigurationSchema.parse({type: 'geojson-dataset-series'});
    if (geojsonSeries.type !== 'geojson-dataset-series') {
      throw new Error('Unexpected series type in test setup');
    }

    fetchGroupedSeriesDataMock.mockResolvedValueOnce(
      makeGroupedResponse({
        series: [{ id: executionSeries.id, unit: 'RON' }],
        rows: [{ series_id: executionSeries.id, siruta_code: '1001', value: 10 }],
      })
    );

    const wrapper = createWrapper();
    const { result } = renderHook(
      () =>
        useAdvancedMapAnalyticsSeriesData({
          series: [executionSeries, geojsonSeries],
          activeSeriesId: executionSeries.id,
          defaultCurrency: 'RON',
          defaultInflationAdjusted: false,
          localValuesBySeriesId: new Map([
            [geojsonSeries.id, new Map([['1001', "32"]])],
          ]),
          localUnitsBySeriesId: new Map([[geojsonSeries.id, 'code']]),
        }),
      { wrapper }
    );

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    expect(fetchGroupedSeriesDataMock).toHaveBeenCalledTimes(1);
    const firstCallArg = fetchGroupedSeriesDataMock.mock.calls[0]?.[0];
    expect(firstCallArg?.series).toHaveLength(1);
    expect(firstCallArg?.series[0]?.id).toBe(executionSeries.id);
  });

  it('supports calculations depending on geojson dataset series', async () => {
    const geojsonSeries = GeoJsonDatasetSeriesConfigurationSchema.parse({type: 'geojson-dataset-series'});
    const calculationSeries = createDefaultAdvancedMapAnalyticsSeries('aggregated-series-calculation');

    if (geojsonSeries.type !== 'geojson-dataset-series') {
      throw new Error('Unexpected geojson series type in test setup');
    }
    if (calculationSeries.type !== 'aggregated-series-calculation') {
      throw new Error('Unexpected calculation series type in test setup');
    }

    calculationSeries.calculation = {
      op: 'sum',
      args: [geojsonSeries.id, 1],
    };

    const wrapper = createWrapper();
    const { result } = renderHook(
      () =>
        useAdvancedMapAnalyticsSeriesData({
          series: [geojsonSeries, calculationSeries],
          activeSeriesId: calculationSeries.id,
          defaultCurrency: 'RON',
          defaultInflationAdjusted: false,
          localValuesBySeriesId: new Map([
            [
              geojsonSeries.id,
              new Map<string, string | undefined>([
                ['1001', "9"],
                ['1002', "4"],
              ]),
            ],
          ]),
          localUnitsBySeriesId: new Map([[geojsonSeries.id, 'inhabitants']]),
        }),
      { wrapper }
    );

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    expect(result.current.valuesBySeriesId.get(calculationSeries.id)?.get('1001')).toBe("10");
    expect(result.current.valuesBySeriesId.get(calculationSeries.id)?.get('1002')).toBe("5");
  });

  it('applies value filters after calculations', async () => {
    const baseSeries = createDefaultAdvancedMapAnalyticsSeries('line-items-aggregated-yearly');
    const calcSeries = createDefaultAdvancedMapAnalyticsSeries('aggregated-series-calculation');
    if (calcSeries.type !== 'aggregated-series-calculation') {
      throw new Error('Unexpected calculation series type in test setup');
    }

    calcSeries.calculation = {
      op: 'sum',
      args: [baseSeries.id, 1],
    };

    fetchGroupedSeriesDataMock.mockResolvedValueOnce(
      makeGroupedResponse({
        series: [{ id: baseSeries.id, unit: 'RON' }],
        rows: [
          { series_id: baseSeries.id, siruta_code: '1001', value: 2 },
          { series_id: baseSeries.id, siruta_code: '1002', value: 10 },
        ],
      })
    );

    const rule = createDefaultAdvancedMapAnalyticsValueFilterRule();
    rule.operator = 'lt';
    rule.value = 5;

    const wrapper = createWrapper();
    const { result } = renderHook(
      () =>
        useAdvancedMapAnalyticsSeriesData({
          series: [baseSeries, calcSeries],
          activeSeriesId: calcSeries.id,
          valueFilterRules: [rule],
          defaultCurrency: 'RON',
          defaultInflationAdjusted: false,
        }),
      { wrapper }
    );

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    expect(result.current.valuesBySeriesId.get(calcSeries.id)?.has('1001')).toBe(true);
    expect(result.current.valuesBySeriesId.get(calcSeries.id)?.has('1002')).toBe(false);
  });

  it('applies active group workspace value filters to whole group values', async () => {
    const populationSeries = GeoJsonDatasetSeriesConfigurationSchema.parse({type: 'geojson-dataset-series'});
    if (populationSeries.type !== 'geojson-dataset-series') {
      throw new Error('Unexpected geojson series type in test setup');
    }
    populationSeries.id = 'population';

    const groupWorkspace: MapGroupWorkspace = {
      id: 'manual-map-groups',
      key: 'manual-map-groups',
      label: 'Manual groups',
      groups: [
        {
          id: 'g1',
          label: 'Group 1',
          primarySirutaCode: '1001',
          memberSirutaCodes: ['1001', '1002'],
          memberOrder: ['1001', '1002'],
        },
        {
          id: 'g2',
          label: 'Group 2',
          primarySirutaCode: '2001',
          memberSirutaCodes: ['2001'],
          memberOrder: ['2001'],
        },
      ],
    };

    const rule = createDefaultAdvancedMapAnalyticsValueFilterRule();
    rule.operator = 'lt';
    rule.value = 500;

    const wrapper = createWrapper();
    const { result } = renderHook(
      () =>
        useAdvancedMapAnalyticsSeriesData({
          series: [populationSeries],
          groupWorkspaces: [groupWorkspace],
          activeGroupWorkspaceId: groupWorkspace.id,
          activeSeriesId: populationSeries.id,
          valueFilterRules: [rule],
          defaultCurrency: 'RON',
          defaultInflationAdjusted: false,
          localValuesBySeriesId: new Map([
            [
              populationSeries.id,
              new Map<string, string | undefined>([
                ['1001', "483"],
                ['1002', "497"],
                ['2001', "489"],
              ]),
            ],
          ]),
        }),
      { wrapper }
    );

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    const filteredValues = result.current.valuesBySeriesId.get(populationSeries.id);
    expect(filteredValues?.has('1001')).toBe(false);
    expect(filteredValues?.has('1002')).toBe(false);
    expect(filteredValues?.get('2001')).toBe("489");
    expect([...(result.current.matchedSirutaCodes ?? [])]).toEqual(['2001']);
  });

  it('never sums an INS percentage series into a group for value filters', async () => {
    const insSeries = createDefaultAdvancedMapAnalyticsSeries('ins-series');
    fetchGroupedSeriesDataMock.mockResolvedValueOnce(
      makeGroupedResponse({
        series: [{ id: insSeries.id, unit: '%' }],
        rows: [
          { series_id: insSeries.id, siruta_code: '1001', value: 30 },
          { series_id: insSeries.id, siruta_code: '1002', value: 40 },
        ],
      })
    );
    const groupWorkspace: MapGroupWorkspace = {
      id: 'manual-map-groups',
      key: 'manual-map-groups',
      label: 'Manual groups',
      groups: [{ id: 'g1', label: 'Group 1', memberSirutaCodes: ['1001', '1002'] }],
    };
    const rule = createDefaultAdvancedMapAnalyticsValueFilterRule();
    rule.operator = 'gt';
    rule.value = 50;

    const wrapper = createWrapper();
    const { result } = renderHook(
      () =>
        useAdvancedMapAnalyticsSeriesData({
          series: [insSeries],
          groupWorkspaces: [groupWorkspace],
          activeGroupWorkspaceId: groupWorkspace.id,
          activeSeriesId: insSeries.id,
          valueFilterRules: [rule],
          defaultCurrency: 'RON',
          defaultInflationAdjusted: false,
        }),
      { wrapper }
    );

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    expect(result.current.unitsBySeriesId.get(insSeries.id)).toBe('%');
    expect(result.current.valuesBySeriesId.get(insSeries.id)?.has('1001')).toBe(false);
  });

  it('does not include calculation warnings from disabled series outside current scope', async () => {
    const baseSeries = createDefaultAdvancedMapAnalyticsSeries('line-items-aggregated-yearly');
    const disabledCalcSeries = createDefaultAdvancedMapAnalyticsSeries('aggregated-series-calculation');
    if (disabledCalcSeries.type !== 'aggregated-series-calculation') {
      throw new Error('Unexpected calculation series type in test setup');
    }

    disabledCalcSeries.enabled = false;
    disabledCalcSeries.calculation = {
      op: 'divide',
      args: [1, 0],
    };

    fetchGroupedSeriesDataMock.mockResolvedValueOnce(
      makeGroupedResponse({
        series: [{ id: baseSeries.id, unit: 'RON' }],
        rows: [{ series_id: baseSeries.id, siruta_code: '1001', value: 10 }],
      })
    );

    const wrapper = createWrapper();
    const { result } = renderHook(
      () =>
        useAdvancedMapAnalyticsSeriesData({
          series: [baseSeries, disabledCalcSeries],
          activeSeriesId: baseSeries.id,
          defaultCurrency: 'RON',
          defaultInflationAdjusted: false,
        }),
      { wrapper }
    );

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    expect(result.current.warnings.some((warning) => warning.seriesId === disabledCalcSeries.id)).toBe(false);
  });

  it('keeps calculation warnings for disabled series used by active value filters', async () => {
    const baseSeries = createDefaultAdvancedMapAnalyticsSeries('line-items-aggregated-yearly');
    const disabledCalcSeries = createDefaultAdvancedMapAnalyticsSeries('aggregated-series-calculation');
    if (disabledCalcSeries.type !== 'aggregated-series-calculation') {
      throw new Error('Unexpected calculation series type in test setup');
    }

    disabledCalcSeries.enabled = false;
    disabledCalcSeries.calculation = {
      op: 'divide',
      args: [1, 0],
    };

    fetchGroupedSeriesDataMock.mockResolvedValueOnce(
      makeGroupedResponse({
        series: [{ id: baseSeries.id, unit: 'RON' }],
        rows: [{ series_id: baseSeries.id, siruta_code: '1001', value: 10 }],
      })
    );

    const sourceRule = createDefaultAdvancedMapAnalyticsValueFilterRule();
    sourceRule.seriesRef = {
      mode: 'series',
      seriesId: disabledCalcSeries.id,
    };
    sourceRule.operator = 'is_defined';

    const wrapper = createWrapper();
    const { result } = renderHook(
      () =>
        useAdvancedMapAnalyticsSeriesData({
          series: [baseSeries, disabledCalcSeries],
          activeSeriesId: baseSeries.id,
          valueFilterRules: [sourceRule],
          defaultCurrency: 'RON',
          defaultInflationAdjusted: false,
        }),
      { wrapper }
    );

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    expect(
      result.current.warnings.some((warning) =>
        warning.type === 'divide_by_zero' && warning.seriesId === disabledCalcSeries.id
      )
    ).toBe(true);
  });

  it('supports active-series dynamic value filter source without refetch', async () => {
    const firstSeries = createDefaultAdvancedMapAnalyticsSeries('line-items-aggregated-yearly');
    const secondSeries = createDefaultAdvancedMapAnalyticsSeries('line-items-aggregated-yearly');

    fetchGroupedSeriesDataMock.mockResolvedValue(
      makeGroupedResponse({
        series: [
          { id: firstSeries.id, unit: 'RON' },
          { id: secondSeries.id, unit: 'RON' },
        ],
        rows: [
          { series_id: firstSeries.id, siruta_code: '1001', value: 10 },
          { series_id: firstSeries.id, siruta_code: '1002', value: 2 },
          { series_id: secondSeries.id, siruta_code: '1001', value: 1 },
          { series_id: secondSeries.id, siruta_code: '1002', value: 20 },
        ],
      })
    );

    const rule = createDefaultAdvancedMapAnalyticsValueFilterRule();
    rule.operator = 'gt';
    rule.value = 5;

    const wrapper = createWrapper();
    const { result, rerender } = renderHook(
      ({ activeSeriesId }) =>
        useAdvancedMapAnalyticsSeriesData({
          series: [firstSeries, secondSeries],
          activeSeriesId,
          valueFilterRules: [rule],
          defaultCurrency: 'RON',
          defaultInflationAdjusted: false,
        }),
      {
        wrapper,
        initialProps: { activeSeriesId: firstSeries.id },
      }
    );

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    expect(result.current.valuesBySeriesId.get(firstSeries.id)?.has('1001')).toBe(true);
    expect(result.current.valuesBySeriesId.get(firstSeries.id)?.has('1002')).toBe(false);
    expect(fetchGroupedSeriesDataMock).toHaveBeenCalledTimes(1);

    rerender({ activeSeriesId: secondSeries.id });

    await waitFor(() => {
      expect(result.current.activeSeriesId).toBe(secondSeries.id);
    });

    expect(result.current.valuesBySeriesId.get(secondSeries.id)?.has('1002')).toBe(true);
    expect(result.current.valuesBySeriesId.get(secondSeries.id)?.has('1001')).toBe(false);
    expect(fetchGroupedSeriesDataMock).toHaveBeenCalledTimes(1);
  });

  it('uses explicit filter source series even when source is disabled for display', async () => {
    const spendingSeries = createDefaultAdvancedMapAnalyticsSeries('line-items-aggregated-yearly');
    const populationSeries = createDefaultAdvancedMapAnalyticsSeries('line-items-aggregated-yearly');
    populationSeries.enabled = false;

    fetchGroupedSeriesDataMock.mockResolvedValueOnce(
      makeGroupedResponse({
        series: [
          { id: spendingSeries.id, unit: 'RON' },
          { id: populationSeries.id, unit: 'inhabitants' },
        ],
        rows: [
          { series_id: spendingSeries.id, siruta_code: '1001', value: 100 },
          { series_id: spendingSeries.id, siruta_code: '1002', value: 200 },
          { series_id: populationSeries.id, siruta_code: '1001', value: 4500 },
          { series_id: populationSeries.id, siruta_code: '1002', value: 1500 },
        ],
      })
    );

    const populationRule = createDefaultAdvancedMapAnalyticsValueFilterRule();
    populationRule.seriesRef = {
      mode: 'series',
      seriesId: populationSeries.id,
    };
    populationRule.operator = 'gte';
    populationRule.value = 3000;

    const wrapper = createWrapper();
    const { result } = renderHook(
      () =>
        useAdvancedMapAnalyticsSeriesData({
          series: [spendingSeries, populationSeries],
          activeSeriesId: spendingSeries.id,
          valueFilterRules: [populationRule],
          defaultCurrency: 'RON',
          defaultInflationAdjusted: false,
        }),
      { wrapper }
    );

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    expect(result.current.valuesBySeriesId.has(populationSeries.id)).toBe(false);
    expect(result.current.valuesBySeriesId.get(spendingSeries.id)?.has('1001')).toBe(true);
    expect(result.current.valuesBySeriesId.get(spendingSeries.id)?.has('1002')).toBe(false);
  });

  it('does not refetch when value filter rules change', async () => {
    const baseSeries = createDefaultAdvancedMapAnalyticsSeries('line-items-aggregated-yearly');

    fetchGroupedSeriesDataMock.mockResolvedValue(
      makeGroupedResponse({
        series: [{ id: baseSeries.id, unit: 'RON' }],
        rows: [
          { series_id: baseSeries.id, siruta_code: '1001', value: 10 },
          { series_id: baseSeries.id, siruta_code: '1002', value: 20 },
        ],
      })
    );

    const wrapper = createWrapper();
    const firstRule = createDefaultAdvancedMapAnalyticsValueFilterRule();
    firstRule.operator = 'gt';
    firstRule.value = 5;

    const secondRule = createDefaultAdvancedMapAnalyticsValueFilterRule();
    secondRule.operator = 'gt';
    secondRule.value = 15;

    const { result, rerender } = renderHook(
      ({ rules }) =>
        useAdvancedMapAnalyticsSeriesData({
          series: [baseSeries],
          activeSeriesId: baseSeries.id,
          valueFilterRules: rules,
          defaultCurrency: 'RON',
          defaultInflationAdjusted: false,
        }),
      {
        wrapper,
        initialProps: { rules: [firstRule] },
      }
    );

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    expect(result.current.valuesBySeriesId.get(baseSeries.id)?.size).toBe(2);
    expect(fetchGroupedSeriesDataMock).toHaveBeenCalledTimes(1);

    rerender({ rules: [secondRule] });

    await waitFor(() => {
      expect(result.current.isFetching).toBe(false);
    });

    expect(result.current.valuesBySeriesId.get(baseSeries.id)?.size).toBe(1);
    expect(fetchGroupedSeriesDataMock).toHaveBeenCalledTimes(1);
  });

  it('does not refetch when stats value filter parameters change', async () => {
    const baseSeries = createDefaultAdvancedMapAnalyticsSeries('line-items-aggregated-yearly');

    fetchGroupedSeriesDataMock.mockResolvedValue(
      makeGroupedResponse({
        series: [{ id: baseSeries.id, unit: 'RON' }],
        rows: [
          { series_id: baseSeries.id, siruta_code: '1001', value: 10 },
          { series_id: baseSeries.id, siruta_code: '1002', value: 20 },
          { series_id: baseSeries.id, siruta_code: '1003', value: 30 },
        ],
      })
    );

    const wrapper = createWrapper();
    const firstRule = createDefaultAdvancedMapAnalyticsStatsValueFilterRule('percentile_band');
    firstRule.minPercentile = 0;
    firstRule.maxPercentile = 50;

    const secondRule = createDefaultAdvancedMapAnalyticsStatsValueFilterRule('percentile_band');
    secondRule.minPercentile = 50;
    secondRule.maxPercentile = 100;

    const { result, rerender } = renderHook(
      ({ rules }) =>
        useAdvancedMapAnalyticsSeriesData({
          series: [baseSeries],
          activeSeriesId: baseSeries.id,
          valueFilterRules: rules,
          defaultCurrency: 'RON',
          defaultInflationAdjusted: false,
        }),
      {
        wrapper,
        initialProps: { rules: [firstRule] },
      }
    );

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    expect(fetchGroupedSeriesDataMock).toHaveBeenCalledTimes(1);
    expect(result.current.valuesBySeriesId.get(baseSeries.id)?.size).toBe(2);

    rerender({ rules: [secondRule] });

    await waitFor(() => {
      expect(result.current.isFetching).toBe(false);
    });

    expect(fetchGroupedSeriesDataMock).toHaveBeenCalledTimes(1);
    expect(result.current.valuesBySeriesId.get(baseSeries.id)?.size).toBe(2);
  });
});


describe('native map request identity', () => {
  it('isolates county, UAT and account-specific responses', () => {
    const series = [createDefaultAdvancedMapAnalyticsSeries('line-items-aggregated-yearly')];
    const uat = advancedMapAnalyticsSeriesDataQueryOptions({series, granularity: 'UAT', authScope: 'owner'});
    const county = advancedMapAnalyticsSeriesDataQueryOptions({series, granularity: 'County', authScope: 'owner'});
    const other = advancedMapAnalyticsSeriesDataQueryOptions({series, granularity: 'County', authScope: 'other'});
    expect(uat.queryKey).not.toEqual(county.queryKey);
    expect(county.queryKey).not.toEqual(other.queryKey);
    // A public map's read has a time limit: it never shares a request with one that has none.
    expect(advancedMapAnalyticsSeriesDataQueryOptions({ series, publicViewer: true }).queryKey).not.toEqual(advancedMapAnalyticsSeriesDataQueryOptions({ series }).queryKey);
    expect(county.staleTime).toBe(0);
    expect(county.gcTime).toBe(0);
  });
  describe('exposes server group values by series and group', () => {
    beforeEach(() => {
      fetchGroupedSeriesDataMock.mockReset();
    });

    function perCapitaFixture() {
      const source = createDefaultAdvancedMapAnalyticsSeries('line-items-aggregated-yearly');
      if (source.type !== 'line-items-aggregated-yearly') throw new Error('Invalid fixture');
      source.filter.normalization = 'per_capita';
      const active: MapGroupWorkspace = { id: 'active', key: 'custom', label: 'Active', groups: [{ id: 'g1', label: 'One', memberSirutaCodes: ['1001', '1002'] }] };
      const other: MapGroupWorkspace = { id: 'other', key: 'custom', label: 'Other', groups: [{ id: 'g1', label: 'Other one', memberSirutaCodes: ['1003'] }] };
      const grouped = createDefaultAdvancedMapAnalyticsSeries('map-grouped-value-series');
      if (grouped.type !== 'map-grouped-value-series') throw new Error('Invalid fixture');
      grouped.sourceSeriesId = source.id;
      grouped.groupWorkspaceId = other.id;
      grouped.aggregation = 'sum';
      const base = makeGroupedResponse({
        series: [{ id: source.id, unit: 'RON/capita' }],
        rows: [{ series_id: source.id, siruta_code: '1001', value: 10 }, { series_id: source.id, siruta_code: '1002', value: 20 }, { series_id: source.id, siruta_code: '1003', value: 40 }],
      });
      const groupValue = (workspaceId: string, members: string[], value: string | null) => ({
        groupWorkspaceId: workspaceId, groupId: 'g1', sourceSeriesId: source.id, memberTerritoryCodes: members, value, unit: 'RON/capita', missingYears: [],
      });
      return { source, grouped, active, other, base, groupValue };
    }

    it('reuses a bundle made for the active group set', async () => {
      const { source, grouped, active, other, base, groupValue } = perCapitaFixture();
      const series = [source, grouped];
      const bundle = { ...base, groupValues: [groupValue('active', ['1001', '1002'], '12.5'), groupValue('other', ['1003'], '40')] };
      const { result } = renderHook(() => useAdvancedMapAnalyticsSeriesData({
        series, groupWorkspaces: [active, other], activeGroupWorkspaceId: 'active', defaultCurrency: 'RON', defaultInflationAdjusted: false,
        bundledGroupedSeriesData: bundle, bundledRemoteBaseSeriesHash: getRemoteGroupedSeriesHash(series),
      }), { wrapper: createWrapper() });
      await waitFor(() => expect(result.current.isLoading).toBe(false));
      expect(fetchGroupedSeriesDataMock).not.toHaveBeenCalled();
      expect(result.current.groupValuesBySeriesId.get(source.id)?.get('g1')).toMatchObject({ groupWorkspaceId: 'active', value: '12.5' });
      expect(result.current.groupValuesBySeriesId.get(source.id)?.size).toBe(1);
    });

    it('fetches live when a saved bundle was made without the active group set', async () => {
      const { source, grouped, active, other, base, groupValue } = perCapitaFixture();
      const series = [source, grouped];
      const oldBundle = { ...base, groupValues: [groupValue('other', ['1003'], '40')] };
      fetchGroupedSeriesDataMock.mockResolvedValue({ ...base, groupValues: [
        { ...groupValue('active', ['1001', '1002'], null), unavailableReason: 'normalization_unavailable' as const },
        groupValue('other', ['1003'], '40'),
      ] });
      const { result } = renderHook(() => useAdvancedMapAnalyticsSeriesData({
        series, groupWorkspaces: [active, other], activeGroupWorkspaceId: 'active', defaultCurrency: 'RON', defaultInflationAdjusted: false,
        bundledGroupedSeriesData: oldBundle, bundledRemoteBaseSeriesHash: getRemoteGroupedSeriesHash(series),
      }), { wrapper: createWrapper() });
      await waitFor(() => expect(result.current.groupValuesBySeriesId.get(source.id)?.get('g1')).toMatchObject({ value: null, unavailableReason: 'normalization_unavailable' }));
      expect(fetchGroupedSeriesDataMock).toHaveBeenCalledTimes(1);
      expect(fetchGroupedSeriesDataMock).toHaveBeenCalledWith(expect.objectContaining({
        groups: expect.arrayContaining([expect.objectContaining({ groupWorkspaceId: 'active', groupId: 'g1', sourceSeriesId: source.id })]),
      }));
    });

    it('keeps the previous values while another group set loads', async () => {
      const { source, active, other, base, groupValue } = perCapitaFixture();
      const second = { ...base, payload: { ...base.payload, data: base.payload.data.replace(',10', ',11') } };
      let resolveSecond: (value: unknown) => void = () => undefined;
      fetchGroupedSeriesDataMock
        .mockResolvedValueOnce({ ...base, groupValues: [groupValue('active', ['1001', '1002'], '15')] })
        .mockImplementationOnce(() => new Promise(resolve => { resolveSecond = resolve; }));
      const { result, rerender } = renderHook(({ activeGroupWorkspaceId }) => useAdvancedMapAnalyticsSeriesData({
        series: [source], groupWorkspaces: [active, other], activeGroupWorkspaceId, defaultCurrency: 'RON', defaultInflationAdjusted: false,
      }), { wrapper: createWrapper(), initialProps: { activeGroupWorkspaceId: 'active' } });
      await waitFor(() => expect(result.current.valuesBySeriesId.get(source.id)?.get('1001')).toBe('10'));

      rerender({ activeGroupWorkspaceId: 'other' });
      await waitFor(() => expect(fetchGroupedSeriesDataMock).toHaveBeenCalledTimes(2));
      expect(result.current.valuesBySeriesId.get(source.id)?.get('1001')).toBe('10');
      expect(result.current.groupValuesBySeriesId.size).toBe(0);

      resolveSecond({ ...second, groupValues: [groupValue('other', ['1003'], '40')] });
      await waitFor(() => expect(result.current.valuesBySeriesId.get(source.id)?.get('1001')).toBe('11'));
      expect(result.current.groupValuesBySeriesId.get(source.id)?.get('g1')).toMatchObject({ groupWorkspaceId: 'other', value: '40' });
    });

    it('never keeps the previous values for other map boundaries', async () => {
      const { source, active, base } = perCapitaFixture();
      fetchGroupedSeriesDataMock
        .mockResolvedValueOnce(base)
        .mockImplementationOnce(() => new Promise(() => undefined));
      const { result, rerender } = renderHook(({ granularity }) => useAdvancedMapAnalyticsSeriesData({
        series: [source], granularity, groupWorkspaces: [active], activeGroupWorkspaceId: 'active', defaultCurrency: 'RON', defaultInflationAdjusted: false,
      }), { wrapper: createWrapper(), initialProps: { granularity: 'UAT' as 'UAT' | 'County' } });
      await waitFor(() => expect(result.current.valuesBySeriesId.get(source.id)?.get('1001')).toBe('10'));

      rerender({ granularity: 'County' });
      await waitFor(() => expect(fetchGroupedSeriesDataMock).toHaveBeenCalledTimes(2));
      expect(result.current.valuesBySeriesId.get(source.id)?.get('1001')).toBeUndefined();
    });

    it('keeps reusing a bundle when no group set is active', async () => {
      const { source, grouped, active, other, base, groupValue } = perCapitaFixture();
      const series = [source, grouped];
      const bundle = { ...base, groupValues: [groupValue('other', ['1003'], '40')] };
      const { result } = renderHook(() => useAdvancedMapAnalyticsSeriesData({
        series, groupWorkspaces: [active, other], defaultCurrency: 'RON', defaultInflationAdjusted: false,
        bundledGroupedSeriesData: bundle, bundledRemoteBaseSeriesHash: getRemoteGroupedSeriesHash(series),
      }), { wrapper: createWrapper() });
      await waitFor(() => expect(result.current.isLoading).toBe(false));
      expect(fetchGroupedSeriesDataMock).not.toHaveBeenCalled();
      expect(result.current.valuesBySeriesId.get(grouped.id)?.get('g1')).toBe('40');
      expect(result.current.groupValuesBySeriesId.size).toBe(0);
    });

    const requestFailed = (message: string, status: number, code?: string) =>
      new MapSeriesRequestError(`Advanced map analytics grouped-series request failed: ${message}`, { status, code });
    const BOUNDARIES = 'Group members must belong to the selected map boundaries';

    it.each([
      ['InvalidInputError', BOUNDARIES],
      ['InvalidInputError', 'Map groups exceed the request budget of 1048576 member-years; reduce groups, members or periods'],
      ['ValidationError', 'Request validation failed'],
    ])('shows the map without group values when the server rejects the groups: %s %s', async (code, message) => {
      const { source, grouped, active, other, base } = perCapitaFixture();
      fetchGroupedSeriesDataMock.mockRejectedValueOnce(requestFailed(message, 400, code)).mockResolvedValueOnce(base);
      const { result } = renderHook(() => useAdvancedMapAnalyticsSeriesData({
        series: [source, grouped], groupWorkspaces: [active, other], activeGroupWorkspaceId: 'active', defaultCurrency: 'RON', defaultInflationAdjusted: false,
      }), { wrapper: createWrapper() });
      await waitFor(() => expect(result.current.valuesBySeriesId.get(source.id)?.get('1001')).toBe('10'));
      expect(result.current.error).toBeNull();
      expect(fetchGroupedSeriesDataMock).toHaveBeenCalledTimes(2);
      expect(fetchGroupedSeriesDataMock.mock.calls[0]?.[0]).toHaveProperty('groups');
      expect(fetchGroupedSeriesDataMock.mock.calls[1]?.[0]).not.toHaveProperty('groups');
      expect(result.current.groupValuesBySeriesId.get(source.id)?.get('g1')).toMatchObject({
        groupWorkspaceId: 'active', value: null, unavailableReason: 'invalid_group_request',
      });
      expect(result.current.valuesBySeriesId.get(grouped.id)?.has('g1')).toBe(true);
      expect(result.current.valuesBySeriesId.get(grouped.id)?.get('g1')).toBeUndefined();
    });

    it.each([
      ['a server error', requestFailed('DB down', 500, 'ProviderError')],
      ['a 400 with another code', requestFailed('Bad request', 400, 'BadRequestError')],
      ['an invalid-input code with another status', requestFailed(BOUNDARIES, 422, 'InvalidInputError')],
      ['an error without status', new Error(`Advanced map analytics grouped-series request failed: ${BOUNDARIES}`)],
      ['a network error', new TypeError('Failed to fetch')],
      ['an auth error', requestFailed('Sign in required for advanced map analytics data.', 401, 'UnauthorizedError')],
    ])('does not retry without groups after %s', async (_label, error) => {
      const { source, active, base } = perCapitaFixture();
      fetchGroupedSeriesDataMock.mockRejectedValueOnce(error).mockResolvedValue(base);
      const { result } = renderHook(() => useAdvancedMapAnalyticsSeriesData({
        series: [source], groupWorkspaces: [active], activeGroupWorkspaceId: 'active', defaultCurrency: 'RON', defaultInflationAdjusted: false,
      }), { wrapper: createWrapper() });
      await waitFor(() => expect(result.current.error).toBe(error));
      expect(fetchGroupedSeriesDataMock).toHaveBeenCalledTimes(1);
    });

    it('fails when the request without groups also fails', async () => {
      const { source, active } = perCapitaFixture();
      const fallbackError = requestFailed('At least one series is required', 400, 'InvalidInputError');
      fetchGroupedSeriesDataMock
        .mockRejectedValueOnce(requestFailed(BOUNDARIES, 400, 'InvalidInputError'))
        .mockRejectedValueOnce(fallbackError);
      const { result } = renderHook(() => useAdvancedMapAnalyticsSeriesData({
        series: [source], groupWorkspaces: [active], activeGroupWorkspaceId: 'active', defaultCurrency: 'RON', defaultInflationAdjusted: false,
      }), { wrapper: createWrapper() });
      await waitFor(() => expect(result.current.error).toBe(fallbackError));
      expect(fetchGroupedSeriesDataMock).toHaveBeenCalledTimes(2);
      expect(fetchGroupedSeriesDataMock.mock.calls[1]?.[0]).not.toHaveProperty('groups');
    });

    it.each([
      ['InvalidInputError', 'At least one series is required'],
      ['ValidationError', 'Request validation failed'],
    ])('does not retry a request without groups after a 400 %s', async (code, message) => {
      const { source } = perCapitaFixture();
      const error = requestFailed(message, 400, code);
      fetchGroupedSeriesDataMock.mockRejectedValue(error);
      const { result } = renderHook(() => useAdvancedMapAnalyticsSeriesData({
        series: [source], defaultCurrency: 'RON', defaultInflationAdjusted: false,
      }), { wrapper: createWrapper() });
      await waitFor(() => expect(result.current.error).toBe(error));
      expect(fetchGroupedSeriesDataMock).toHaveBeenCalledTimes(1);
      expect(fetchGroupedSeriesDataMock.mock.calls[0]?.[0]).not.toHaveProperty('groups');
    });
  });

  it('rejects UAT snapshots and fetches county values through the hook', async () => {
    const series = [createDefaultAdvancedMapAnalyticsSeries('line-items-aggregated-yearly')];
    const bundle = makeGroupedResponse({ series, rows: [{ series_id: series[0].id, siruta_code: '54975', value: 10 }] });
    const county = { ...makeGroupedResponse({ series, rows: [{ series_id: series[0].id, siruta_code: 'CJ', value: 20 }] }), manifest: { ...bundle.manifest, granularity: 'County' as const } };
    fetchGroupedSeriesDataMock.mockReset().mockResolvedValue(county);
    const { result } = renderHook(() => useAdvancedMapAnalyticsSeriesData({ series, granularity: 'County', defaultCurrency: 'RON', defaultInflationAdjusted: false, bundledGroupedSeriesData: bundle, bundledRemoteBaseSeriesHash: getRemoteGroupedSeriesHash(series) }), { wrapper: createWrapper() });
    expect(result.current.valuesBySeriesId.get(series[0].id)?.get('54975')).toBeUndefined();
    await waitFor(() => expect(result.current.valuesBySeriesId.get(series[0].id)?.get('CJ')).toBe('20'));
    expect(fetchGroupedSeriesDataMock).toHaveBeenCalledWith(expect.objectContaining({ granularity: 'County' }));
    expect(result.current.valuesBySeriesId.get(series[0].id)?.get('54975')).toBeUndefined();
  });
});
