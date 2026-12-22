import { describe, expect, it } from 'vitest';
import {
  createDefaultAdvancedMapAnalyticsSeries,
  AdvancedMapAnalyticsUrlStateSchema,
  MapGroupedValueSeriesConfigurationSchema,
  type AdvancedMapAnalyticsUrlState,
} from '@/schemas/advanced-map-analytics';
import { CustomSeriesConfigurationSchema } from '@/schemas/charts';
import {
  applySetActiveSeries,
  applyToggleSeriesEnabled,
  convertSeriesToType,
  duplicateSeriesAfterSource,
  ensureActiveSeriesSelectionForGroupWorkspace,
  filterSeriesByGroupWorkspace,
  normalizePastedMapSeries,
  reorderSeriesByIds,
} from './advanced-map-analytics-series-utils';

describe('advanced-map-analytics-series-utils', () => {
  it('reorders series deterministically by drag ids', () => {
    const first = createDefaultAdvancedMapAnalyticsSeries('line-items-aggregated-yearly');
    const second = createDefaultAdvancedMapAnalyticsSeries('commitments-analytics');
    const third = createDefaultAdvancedMapAnalyticsSeries('ins-series');

    const reordered = reorderSeriesByIds([first, second, third], first.id, third.id);

    expect(reordered.map((series) => series.id)).toEqual([second.id, third.id, first.id]);
  });

  it('sets active series and enables it if disabled', () => {
    const base = createDefaultAdvancedMapAnalyticsSeries('line-items-aggregated-yearly');
    base.enabled = false;

    const initialState = AdvancedMapAnalyticsUrlStateSchema.parse({
      series: [base],
      activeSeriesId: undefined,
    });

    const nextState = applySetActiveSeries(initialState, base.id);

    expect(nextState.activeSeriesId).toBe(base.id);
    expect(nextState.series[0]?.enabled).toBe(true);
  });

  it('sets active group workspace when activating a grouped calculation series', () => {
    const base = createDefaultAdvancedMapAnalyticsSeries('line-items-aggregated-yearly');
    base.id = 'base';
    const grouped = MapGroupedValueSeriesConfigurationSchema.parse({
      id: 'grouped',
      type: 'map-grouped-value-series',
      sourceSeriesId: base.id,
      groupWorkspaceId: 'county',
      aggregation: 'sum',
    });
    const calculation = createDefaultAdvancedMapAnalyticsSeries('aggregated-series-calculation');
    if (calculation.type !== 'aggregated-series-calculation') {
      throw new Error('Expected calculation series');
    }
    calculation.id = 'calc';
    calculation.calculation = {
      op: 'multiply',
      args: [grouped.id, 2],
    };

    const initialState = AdvancedMapAnalyticsUrlStateSchema.parse({
      series: [base, grouped, calculation],
      activeSeriesId: base.id,
    });

    const nextState = applySetActiveSeries(initialState, calculation.id);

    expect(nextState.activeSeriesId).toBe(calculation.id);
    expect(nextState.activeGroupWorkspaceId).toBe('county');
  });

  it('promotes the first enabled series when disabling the active series', () => {
    const base = createDefaultAdvancedMapAnalyticsSeries('line-items-aggregated-yearly');
    const fallback = createDefaultAdvancedMapAnalyticsSeries('commitments-analytics');

    const initialState = AdvancedMapAnalyticsUrlStateSchema.parse({
      series: [base, fallback],
      activeSeriesId: base.id,
    });

    const nextState = applyToggleSeriesEnabled(initialState, base.id, false);

    expect(nextState.activeSeriesId).toBe(fallback.id);
    expect(nextState.series[0]?.enabled).toBe(false);
  });

  it('leaves every series off and no active series when the last enabled series is disabled', () => {
    const firstSeries = createDefaultAdvancedMapAnalyticsSeries('line-items-aggregated-yearly');
    const secondSeries = createDefaultAdvancedMapAnalyticsSeries('commitments-analytics');
    secondSeries.enabled = false;

    const initialState = AdvancedMapAnalyticsUrlStateSchema.parse({
      series: [firstSeries, secondSeries],
      activeSeriesId: firstSeries.id,
    });

    const nextState = applyToggleSeriesEnabled(initialState, firstSeries.id, false);

    expect(nextState.activeSeriesId).toBeUndefined();
    expect(nextState.series.map((series) => series.enabled)).toEqual([false, false]);

    const reloadedState = AdvancedMapAnalyticsUrlStateSchema.parse(nextState);
    expect(reloadedState.activeSeriesId).toBeUndefined();
    expect(reloadedState.series.map((series) => series.enabled)).toEqual([false, false]);
  });

  it('makes a series active when it is enabled while no series is active', () => {
    const firstSeries = createDefaultAdvancedMapAnalyticsSeries('line-items-aggregated-yearly');
    firstSeries.enabled = false;
    const secondSeries = createDefaultAdvancedMapAnalyticsSeries('commitments-analytics');
    secondSeries.enabled = false;

    const initialState = AdvancedMapAnalyticsUrlStateSchema.parse({
      series: [firstSeries, secondSeries],
      activeSeriesId: undefined,
    });

    const nextState = applyToggleSeriesEnabled(initialState, secondSeries.id, true);

    expect(nextState.activeSeriesId).toBe(secondSeries.id);
    expect(nextState.series.map((series) => series.enabled)).toEqual([false, true]);
  });

  describe('with two group workspaces', () => {
    function toggleInVisibleWorkspace(
      state: AdvancedMapAnalyticsUrlState,
      seriesId: string,
      enabled: boolean
    ): AdvancedMapAnalyticsUrlState {
      const nextState = applyToggleSeriesEnabled(state, seriesId, enabled);
      const ensuredSelection = ensureActiveSeriesSelectionForGroupWorkspace(
        nextState.series,
        nextState.activeSeriesId,
        state.activeGroupWorkspaceId
      );

      return {
        ...nextState,
        series: ensuredSelection.series,
        activeSeriesId: ensuredSelection.activeSeriesId,
      };
    }

    function switchWorkspace(
      state: AdvancedMapAnalyticsUrlState,
      groupWorkspaceId: string | undefined
    ): AdvancedMapAnalyticsUrlState {
      const ensuredSelection = ensureActiveSeriesSelectionForGroupWorkspace(
        state.series,
        state.activeSeriesId,
        groupWorkspaceId
      );

      return {
        ...state,
        activeGroupWorkspaceId: groupWorkspaceId,
        series: ensuredSelection.series,
        activeSeriesId: ensuredSelection.activeSeriesId,
      };
    }

    it('keeps the last visible series off and leaves the other workspace flags as they were', () => {
      const countySeries = createDefaultAdvancedMapAnalyticsSeries('commitments-analytics');
      countySeries.id = 'county_series';
      countySeries.groupWorkspaceId = 'county';
      countySeries.enabled = false;
      const visibleSeries = createDefaultAdvancedMapAnalyticsSeries('line-items-aggregated-yearly');
      visibleSeries.id = 'visible_series';

      const initialState = AdvancedMapAnalyticsUrlStateSchema.parse({
        series: [countySeries, visibleSeries],
        activeSeriesId: visibleSeries.id,
        activeGroupWorkspaceId: undefined,
      });

      const nextState = toggleInVisibleWorkspace(initialState, visibleSeries.id, false);

      expect(nextState.activeSeriesId).toBeUndefined();
      expect(nextState.series.map((series) => [series.id, series.enabled])).toEqual([
        ['county_series', false],
        ['visible_series', false],
      ]);
    });

    it('keeps the result when switching to the other workspace and back', () => {
      const countySeries = createDefaultAdvancedMapAnalyticsSeries('commitments-analytics');
      countySeries.id = 'county_series';
      countySeries.groupWorkspaceId = 'county';
      const visibleSeries = createDefaultAdvancedMapAnalyticsSeries('line-items-aggregated-yearly');
      visibleSeries.id = 'visible_series';

      const initialState = AdvancedMapAnalyticsUrlStateSchema.parse({
        series: [countySeries, visibleSeries],
        activeSeriesId: visibleSeries.id,
        activeGroupWorkspaceId: undefined,
      });

      const toggledState = toggleInVisibleWorkspace(initialState, visibleSeries.id, false);
      expect(toggledState.activeSeriesId).toBeUndefined();

      const countyState = switchWorkspace(toggledState, 'county');
      expect(countyState.activeSeriesId).toBe('county_series');

      const backState = switchWorkspace(countyState, undefined);
      expect(backState.activeSeriesId).toBeUndefined();
      expect(backState.series.map((series) => [series.id, series.enabled])).toEqual([
        ['county_series', true],
        ['visible_series', false],
      ]);
    });

    it('does not enable a series of a workspace that has none enabled when switching to it', () => {
      const countySeries = createDefaultAdvancedMapAnalyticsSeries('commitments-analytics');
      countySeries.id = 'county_series';
      countySeries.groupWorkspaceId = 'county';
      countySeries.enabled = false;
      const visibleSeries = createDefaultAdvancedMapAnalyticsSeries('line-items-aggregated-yearly');
      visibleSeries.id = 'visible_series';

      const initialState = AdvancedMapAnalyticsUrlStateSchema.parse({
        series: [countySeries, visibleSeries],
        activeSeriesId: visibleSeries.id,
        activeGroupWorkspaceId: undefined,
      });

      const countyState = switchWorkspace(initialState, 'county');

      expect(countyState.activeSeriesId).toBeUndefined();
      expect(countyState.series.map((series) => [series.id, series.enabled])).toEqual([
        ['county_series', false],
        ['visible_series', true],
      ]);
    });
  });

  it('picks the next enabled series of the workspace when the active series is deleted', () => {
    const deletedSeries = createDefaultAdvancedMapAnalyticsSeries('line-items-aggregated-yearly');
    deletedSeries.id = 'deleted';
    const disabledSeries = createDefaultAdvancedMapAnalyticsSeries('commitments-analytics');
    disabledSeries.id = 'disabled';
    disabledSeries.enabled = false;
    const nextEnabledSeries = createDefaultAdvancedMapAnalyticsSeries('ins-series');
    nextEnabledSeries.id = 'next_enabled';

    const result = ensureActiveSeriesSelectionForGroupWorkspace(
      [disabledSeries, nextEnabledSeries],
      deletedSeries.id,
      undefined
    );

    expect(result.activeSeriesId).toBe('next_enabled');
    expect(result.series.map((series) => series.enabled)).toEqual([false, true]);
  });

  it('leaves the remaining series off when the deleted active series was the last enabled one', () => {
    const deletedSeries = createDefaultAdvancedMapAnalyticsSeries('line-items-aggregated-yearly');
    deletedSeries.id = 'deleted';
    const disabledSeries = createDefaultAdvancedMapAnalyticsSeries('commitments-analytics');
    disabledSeries.id = 'disabled';
    disabledSeries.enabled = false;

    const result = ensureActiveSeriesSelectionForGroupWorkspace([disabledSeries], deletedSeries.id, undefined);

    expect(result.activeSeriesId).toBeUndefined();
    expect(result.series.map((series) => series.enabled)).toEqual([false]);
  });

  it('filters series by active group workspace scope', () => {
    const defaultSeries = createDefaultAdvancedMapAnalyticsSeries('line-items-aggregated-yearly');
    const countySeries = createDefaultAdvancedMapAnalyticsSeries('commitments-analytics');
    countySeries.groupWorkspaceId = 'county';

    expect(filterSeriesByGroupWorkspace([defaultSeries, countySeries], undefined)).toEqual([defaultSeries]);
    expect(filterSeriesByGroupWorkspace([defaultSeries, countySeries], 'county')).toEqual([countySeries]);
  });

  it('selects active series inside the requested group workspace scope', () => {
    const defaultSeries = createDefaultAdvancedMapAnalyticsSeries('line-items-aggregated-yearly');
    const countySeries = createDefaultAdvancedMapAnalyticsSeries('commitments-analytics');
    countySeries.groupWorkspaceId = 'county';

    const result = ensureActiveSeriesSelectionForGroupWorkspace(
      [defaultSeries, countySeries],
      defaultSeries.id,
      'county'
    );

    expect(result.activeSeriesId).toBe(countySeries.id);
  });

  it('does not preserve geojson default units when changing series type', () => {
    const geojsonSeries = createDefaultAdvancedMapAnalyticsSeries('geojson-dataset-series');
    if (geojsonSeries.type !== 'geojson-dataset-series') {
      throw new Error('Expected geojson series');
    }

    geojsonSeries.unit = 'inhabitants';
    const converted = convertSeriesToType(geojsonSeries, 'line-items-aggregated-yearly');

    expect((converted.unit ?? '').trim()).toBe('');
  });

  it('preserves series group workspace scope when changing type', () => {
    const sourceSeries = createDefaultAdvancedMapAnalyticsSeries('geojson-dataset-series');
    sourceSeries.groupWorkspaceId = 'county';
    sourceSeries.granularity = 'county';

    const converted = convertSeriesToType(sourceSeries, 'line-items-aggregated-yearly');

    expect(converted.groupWorkspaceId).toBe('county');
    expect(converted.granularity).toBe('county');
  });

  it('duplicates a series directly after source with a fresh id', () => {
    const first = createDefaultAdvancedMapAnalyticsSeries('line-items-aggregated-yearly');
    const second = createDefaultAdvancedMapAnalyticsSeries('commitments-analytics');

    first.label = 'Cheltuieli';
    const duplicateResult = duplicateSeriesAfterSource([first, second], first.id);

    expect(duplicateResult.series).toHaveLength(3);
    expect(duplicateResult.series[0]?.id).toBe(first.id);
    expect(duplicateResult.series[1]?.id).not.toBe(first.id);
    expect(duplicateResult.series[0]?.label).toBe('Cheltuieli');
    expect(duplicateResult.series[1]?.label).toBe('Cheltuieli (copy)');
    expect(duplicateResult.series[2]?.id).toBe(second.id);
    expect(duplicateResult.duplicatedSeries?.id).toBe(duplicateResult.series[1]?.id);
  });

  it('keeps the exclude-transfers option when duplicating either series kind (BUD-1WE7)', () => {
    for (const type of ['line-items-aggregated-yearly', 'commitments-analytics'] as const) {
      const source = createDefaultAdvancedMapAnalyticsSeries(type);
      (source as unknown as { filter: Record<string, unknown> }).filter.exclude_transfers = true;
      const { duplicatedSeries } = duplicateSeriesAfterSource([source], source.id);
      expect((duplicatedSeries as unknown as { filter: Record<string, unknown> }).filter.exclude_transfers).toBe(true);
    }
  });

  it('scopes duplicated series to the target group workspace instead of preserving the source scope', () => {
    const sourceSeries = createDefaultAdvancedMapAnalyticsSeries('line-items-aggregated-yearly');
    sourceSeries.groupWorkspaceId = 'source_workspace';

    const duplicateResult = duplicateSeriesAfterSource(
      [sourceSeries],
      sourceSeries.id,
      undefined,
      'target_workspace'
    );

    expect(duplicateResult.duplicatedSeries?.groupWorkspaceId).toBe('target_workspace');
  });

  it('clears duplicated series group workspace when duplicating into the default workspace', () => {
    const sourceSeries = createDefaultAdvancedMapAnalyticsSeries('line-items-aggregated-yearly');
    sourceSeries.groupWorkspaceId = 'source_workspace';

    const duplicateResult = duplicateSeriesAfterSource([sourceSeries], sourceSeries.id);

    expect(duplicateResult.duplicatedSeries?.groupWorkspaceId).toBeUndefined();
  });

  it('keeps grouped value series workspace when no duplicate target workspace is provided', () => {
    const sourceSeries = createDefaultAdvancedMapAnalyticsSeries('map-grouped-value-series');
    if (sourceSeries.type !== 'map-grouped-value-series') {
      throw new Error('Expected grouped value series.');
    }
    sourceSeries.groupWorkspaceId = 'source_workspace';

    const duplicateResult = duplicateSeriesAfterSource([sourceSeries], sourceSeries.id);

    expect(duplicateResult.duplicatedSeries?.groupWorkspaceId).toBe('source_workspace');
  });

  it('uses preferred duplicate id when available', () => {
    const sourceSeries = createDefaultAdvancedMapAnalyticsSeries('line-items-aggregated-yearly');
    const preferredDuplicateId = 'preferred';

    const duplicateResult = duplicateSeriesAfterSource(
      [sourceSeries],
      sourceSeries.id,
      preferredDuplicateId
    );

    expect(duplicateResult.series).toHaveLength(2);
    expect(duplicateResult.series[1]?.id).toBe(preferredDuplicateId);
    expect(duplicateResult.duplicatedSeries?.id).toBe(preferredDuplicateId);
  });

  it('falls back to a generated id when preferred duplicate id is occupied', () => {
    const sourceSeries = createDefaultAdvancedMapAnalyticsSeries('line-items-aggregated-yearly');

    const duplicateResult = duplicateSeriesAfterSource(
      [sourceSeries],
      sourceSeries.id,
      sourceSeries.id
    );

    expect(duplicateResult.series).toHaveLength(2);
    expect(duplicateResult.series[1]?.id).not.toBe(sourceSeries.id);
    expect(duplicateResult.duplicatedSeries?.id).toBe(duplicateResult.series[1]?.id);
  });

  it('remaps pasted series ids and rewrites internal calculation references', () => {
    const existingSeries = createDefaultAdvancedMapAnalyticsSeries('line-items-aggregated-yearly');
    existingSeries.id = 'existing';

    const dependencySeries = createDefaultAdvancedMapAnalyticsSeries('line-items-aggregated-yearly');
    dependencySeries.id = 'dep-1';
    dependencySeries.label = 'Dependency';

    const calculationSeries = createDefaultAdvancedMapAnalyticsSeries('aggregated-series-calculation');
    if (calculationSeries.type !== 'aggregated-series-calculation') {
      throw new Error('Expected calculation series');
    }
    calculationSeries.id = 'calc-1';
    calculationSeries.label = 'Calculation';
    calculationSeries.calculation = {
      op: 'sum',
      args: ['dep-1', 'existing'],
    };

    const clipboardText = JSON.stringify({
      type: 'advanced-map-series-copy',
      payload: [calculationSeries, dependencySeries],
    });

    const normalizedPasteResult = normalizePastedMapSeries(
      clipboardText,
      [existingSeries],
      'target_workspace'
    );
    expect(normalizedPasteResult).not.toBeNull();
    expect(normalizedPasteResult?.seriesToInsert).toHaveLength(2);

    const pastedSeriesByLabel = new Map(
      normalizedPasteResult?.seriesToInsert.map((series) => [series.label, series]) ?? []
    );
    const pastedDependencySeries = pastedSeriesByLabel.get('Dependency');
    const pastedCalculationSeries = pastedSeriesByLabel.get('Calculation');
    if (!pastedDependencySeries || !pastedCalculationSeries) {
      throw new Error('Expected pasted dependency and calculation series');
    }

    expect(pastedDependencySeries.id).not.toBe('dep-1');
    expect(pastedCalculationSeries.id).not.toBe('calc-1');
    expect(pastedCalculationSeries.type).toBe('aggregated-series-calculation');
    if (pastedCalculationSeries.type !== 'aggregated-series-calculation') {
      throw new Error('Expected pasted calculation series');
    }

    expect(pastedCalculationSeries.calculation.args).toContain(pastedDependencySeries.id);
    expect(pastedCalculationSeries.calculation.args).toContain('existing');
    expect(pastedCalculationSeries.calculation.args).not.toContain('dep-1');
    expect(pastedDependencySeries.groupWorkspaceId).toBe('target_workspace');
    expect(pastedCalculationSeries.groupWorkspaceId).toBe('target_workspace');
  });

  it('clears pasted series workspace when pasting into the default workspace', () => {
    const copiedSeries = createDefaultAdvancedMapAnalyticsSeries('line-items-aggregated-yearly');
    copiedSeries.id = 'source_series';
    copiedSeries.groupWorkspaceId = 'source_workspace';

    const clipboardText = JSON.stringify({
      type: 'advanced-map-series-copy',
      payload: [copiedSeries],
    });

    const normalizedPasteResult = normalizePastedMapSeries(clipboardText, []);

    expect(normalizedPasteResult?.seriesToInsert[0]?.groupWorkspaceId).toBeUndefined();
  });

  it('keeps pasted grouped value series workspace when pasting into the default workspace', () => {
    const copiedSeries = createDefaultAdvancedMapAnalyticsSeries('map-grouped-value-series');
    if (copiedSeries.type !== 'map-grouped-value-series') {
      throw new Error('Expected grouped value series.');
    }
    copiedSeries.id = 'source_series';
    copiedSeries.sourceSeriesId = 'base_series';
    copiedSeries.groupWorkspaceId = 'source_workspace';

    const clipboardText = JSON.stringify({
      type: 'advanced-map-series-copy',
      payload: [copiedSeries],
    });

    const normalizedPasteResult = normalizePastedMapSeries(clipboardText, []);

    expect(normalizedPasteResult?.seriesToInsert[0]?.groupWorkspaceId).toBe('source_workspace');
  });

  it('accepts chart clipboard payload and skips unsupported series types', () => {
    const compatibleSeries = createDefaultAdvancedMapAnalyticsSeries('line-items-aggregated-yearly');
    const unsupportedSeries = CustomSeriesConfigurationSchema.parse({
      type: 'custom-series',
      id: 'custom-series',
      label: 'Unsupported custom series',
    });

    const chartClipboardText = JSON.stringify({
      type: 'chart-series-copy',
      payload: [compatibleSeries, unsupportedSeries],
    });

    const normalizedPasteResult = normalizePastedMapSeries(chartClipboardText, []);
    expect(normalizedPasteResult).not.toBeNull();
    expect(normalizedPasteResult?.sourceType).toBe('chart-series-copy');
    expect(normalizedPasteResult?.seriesToInsert).toHaveLength(1);
    expect(normalizedPasteResult?.seriesToInsert[0]?.type).toBe('line-items-aggregated-yearly');
    expect(normalizedPasteResult?.skippedUnsupportedCount).toBe(1);
  });

  it('skips chart calculation series when dependencies are removed as incompatible', () => {
    const dependencySeries = createDefaultAdvancedMapAnalyticsSeries('line-items-aggregated-yearly');
    dependencySeries.id = 'dep-1';

    const calculationSeries = createDefaultAdvancedMapAnalyticsSeries('aggregated-series-calculation');
    if (calculationSeries.type !== 'aggregated-series-calculation') {
      throw new Error('Expected calculation series');
    }
    calculationSeries.id = 'calc-1';
    calculationSeries.calculation = {
      op: 'sum',
      args: ['dep-1', 'unsupported-dependency'],
    };

    const unsupportedSeries = CustomSeriesConfigurationSchema.parse({
      type: 'custom-series',
      id: 'unsupported-dependency',
      label: 'Unsupported custom series',
    });

    const chartClipboardText = JSON.stringify({
      type: 'chart-series-copy',
      payload: [dependencySeries, calculationSeries, unsupportedSeries],
    });

    const normalizedPasteResult = normalizePastedMapSeries(chartClipboardText, []);
    expect(normalizedPasteResult).not.toBeNull();
    expect(normalizedPasteResult?.sourceType).toBe('chart-series-copy');
    expect(normalizedPasteResult?.seriesToInsert).toHaveLength(1);
    expect(normalizedPasteResult?.seriesToInsert[0]?.id).not.toBe('dep-1');
    expect(normalizedPasteResult?.seriesToInsert[0]?.type).toBe('line-items-aggregated-yearly');
    expect(normalizedPasteResult?.skippedUnsupportedCount).toBe(2);
  });
});
