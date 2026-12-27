import { describe, expect, it, vi } from 'vitest';
import {
  ADVANCED_MAP_ANALYTICS_VERSION,
  AdvancedMapAnalyticsBinSchema,
  createUniqueAdvancedMapAnalyticsId,
  createDefaultAdvancedMapAnalyticsBinsPreset,
  createDefaultAdvancedMapAnalyticsWidgets,
  createDefaultAdvancedMapAnalyticsStatsValueFilterRule,
  createDefaultAdvancedMapAnalyticsValueFilterRule,
  createDefaultAdvancedMapAnalyticsSeries,
  AdvancedMapAnalyticsUrlStateSchema,
  GEOJSON_POPULATION_DATASET_KEYS,
  MapGroupedValueSeriesConfigurationSchema,
  MapGroupWorkspaceSchema,
  UploadedMapDatasetSeriesConfigurationSchema,
  AnalysisReportSettingsSchema,
  createDefaultAnalysisReportSettings,
  REPORT_SECTIONS,
} from '@/schemas/advanced-map-analytics';
import publicRead from '@/features/map-viewer/model/__fixtures__/public-read-test-map.json';

const DEFAULT_ANALYSIS_REPORT = {
  unusualK: 3,
  sections: { distribution: true, unusual: true, groups: true, relations: true },
};

// The shape the editor saved before `analysisReport` existed (its keys as in the public read fixture's snapshot).
function createOldEditorSnapshotState(analyticsWidgets: unknown[]) {
  return {
    version: 1,
    series: publicRead.data.snapshot.state.series.slice(0, 2),
    activeSeriesId: 'expenses',
    groupWorkspaces: [],
    valueFilters: { rules: [] },
    activeView: 'analytics',
    mapViewType: 'UAT',
    analyticsWidgets,
    mapName: 'Old editor snapshot',
    mapLayers: { countyBoundaries: true, roads: false, populationGrid: false },
    seriesPanelCollapsed: false,
    configPanelCollapsed: false,
    valueFiltersPanelCollapsed: false,
    binsPanelCollapsed: false,
    binsPresets: [],
    tableBinFiltersByPresetId: {},
    mapCenter: [45.9, 24.9],
    mapZoom: 7,
  };
}

describe('analysisReport', () => {
  it('lists the four report sections', () => {
    expect(REPORT_SECTIONS).toEqual(['distribution', 'unusual', 'groups', 'relations']);
  });

  it('gives an empty state the defaults', () => {
    expect(AdvancedMapAnalyticsUrlStateSchema.parse({}).analysisReport).toEqual(DEFAULT_ANALYSIS_REPORT);
    expect(createDefaultAnalysisReportSettings()).toEqual(DEFAULT_ANALYSIS_REPORT);
  });

  it('parses the public read fixture, an old map, with the defaults', () => {
    const parsed = AdvancedMapAnalyticsUrlStateSchema.parse(publicRead.data.snapshot.state);
    expect(parsed.analysisReport).toEqual(DEFAULT_ANALYSIS_REPORT);
    expect(parsed.series.map((series) => series.id)).toEqual(['expenses', 'population-2021', 'expenses-metro']);
  });

  it('parses an old editor snapshot without a series choice with the defaults', () => {
    const parsed = AdvancedMapAnalyticsUrlStateSchema.parse(
      createOldEditorSnapshotState([
        { key: 'series_coverage', enabled: true, showCoveragePercent: true },
        { key: 'distribution', enabled: true, binCount: 10 },
        { key: 'outliers', enabled: true, method: 'iqr', iqrMultiplier: 1.5, limit: 10 },
      ])
    );
    expect(parsed.analysisReport).toEqual(DEFAULT_ANALYSIS_REPORT);
  });

  it('seeds the default series from the old distribution widget, before the outliers one', () => {
    const parsed = AdvancedMapAnalyticsUrlStateSchema.parse(
      createOldEditorSnapshotState([
        { key: 'outliers', enabled: true, seriesId: 'population-2021' },
        { key: 'distribution', enabled: false, seriesId: 'expenses' },
      ])
    );
    expect(parsed.analysisReport).toEqual({ ...DEFAULT_ANALYSIS_REPORT, defaultSeriesId: 'expenses' });
    expect(parsed.analysisReport.defaultVersusId).toBeUndefined();
  });

  it('seeds the default series from the old outliers widget when the distribution one has none', () => {
    const parsed = AdvancedMapAnalyticsUrlStateSchema.parse(
      createOldEditorSnapshotState([
        { key: 'distribution', enabled: true, seriesId: '' },
        { key: 'outliers', enabled: true, seriesId: 'population-2021', scatterXSeriesId: 'expenses' },
      ])
    );
    expect(parsed.analysisReport).toEqual({ ...DEFAULT_ANALYSIS_REPORT, defaultSeriesId: 'population-2021' });
  });

  it('seeds only once: a parsed state parses to itself, and a cleared default stays cleared', () => {
    const oldState = createOldEditorSnapshotState([{ key: 'distribution', seriesId: 'expenses' }]);
    const parsed = AdvancedMapAnalyticsUrlStateSchema.parse(oldState);
    const reparsed = AdvancedMapAnalyticsUrlStateSchema.parse(JSON.parse(JSON.stringify(parsed)));
    expect(reparsed).toEqual(parsed);

    const cleared = { ...parsed, analysisReport: { ...parsed.analysisReport, defaultSeriesId: undefined } };
    const reparsedCleared = AdvancedMapAnalyticsUrlStateSchema.parse(JSON.parse(JSON.stringify(cleared)));
    expect(reparsedCleared.analysisReport.defaultSeriesId).toBeUndefined();
    expect(reparsedCleared.analyticsWidgets.find((widget) => widget.key === 'distribution')).toMatchObject({ seriesId: 'expenses' });
  });

  it('never seeds over settings the state already has', () => {
    const parsed = AdvancedMapAnalyticsUrlStateSchema.parse({
      ...createOldEditorSnapshotState([{ key: 'distribution', seriesId: 'expenses' }]),
      analysisReport: { defaultSeriesId: 'population-2021', unusualK: 2 },
    });
    expect(parsed.analysisReport).toEqual({ ...DEFAULT_ANALYSIS_REPORT, defaultSeriesId: 'population-2021', unusualK: 2 });
  });

  it('keeps valid author settings', () => {
    const settings = {
      defaultSeriesId: 'expenses',
      defaultVersusId: 'population-2021',
      unusualK: 1.5,
      sections: { distribution: true, unusual: false, groups: false, relations: true },
    };
    expect(AdvancedMapAnalyticsUrlStateSchema.parse({ analysisReport: settings }).analysisReport).toEqual(settings);
    expect(AnalysisReportSettingsSchema.parse({ unusualK: 1 }).unusualK).toBe(1);
    expect(AnalysisReportSettingsSchema.parse({ unusualK: 6 }).unusualK).toBe(6);
  });

  it.each([
    ['missing', undefined],
    ['a string', 'k=3'],
    ['zero', 0],
    ['above the range', 7],
    ['below the range', 0.5],
    ['NaN', Number.NaN],
    ['null', null],
  ])('falls back to k = 3 when unusualK is %s, keeping the other settings', (_label, unusualK) => {
    const parsed = AdvancedMapAnalyticsUrlStateSchema.parse({
      analysisReport: { defaultSeriesId: 'expenses', unusualK, sections: { groups: false } },
    });
    expect(parsed.analysisReport).toEqual({
      defaultSeriesId: 'expenses',
      unusualK: 3,
      sections: { distribution: true, unusual: true, groups: false, relations: true },
    });
  });

  it('drops invalid series ids and keeps the valid sibling', () => {
    const parsed = AdvancedMapAnalyticsUrlStateSchema.parse({
      analysisReport: { defaultSeriesId: 42, defaultVersusId: 'population-2021' },
    });
    expect(parsed.analysisReport.defaultSeriesId).toBeUndefined();
    expect(parsed.analysisReport.defaultVersusId).toBe('population-2021');
    expect(AnalysisReportSettingsSchema.parse({ defaultSeriesId: '' }).defaultSeriesId).toBeUndefined();
  });

  it('falls back per section, and for sections that are not an object', () => {
    expect(
      AnalysisReportSettingsSchema.parse({ unusualK: 2, sections: { distribution: 'no', unusual: false, groups: null } }).sections
    ).toEqual({ distribution: true, unusual: false, groups: true, relations: true });
    expect(AnalysisReportSettingsSchema.parse({ unusualK: 2, sections: 'all' })).toEqual({ ...DEFAULT_ANALYSIS_REPORT, unusualK: 2 });
    expect(AnalysisReportSettingsSchema.parse({ unusualK: 2, sections: null })).toEqual({ ...DEFAULT_ANALYSIS_REPORT, unusualK: 2 });
  });

  it.each([
    ['a string', 'report'],
    ['null', null],
    ['an array', []],
    ['a number', 3],
  ])('falls back to the defaults when analysisReport is %s, and the map still parses', (_label, analysisReport) => {
    const result = AdvancedMapAnalyticsUrlStateSchema.safeParse({ mapName: 'Broken settings', analysisReport });
    expect(result.success).toBe(true);
    expect(result.data?.analysisReport).toEqual(DEFAULT_ANALYSIS_REPORT);
    expect(result.data?.mapName).toBe('Broken settings');
  });

  it('drops unknown keys', () => {
    expect(AnalysisReportSettingsSchema.parse({ unusualK: 2, extra: true })).toEqual({ ...DEFAULT_ANALYSIS_REPORT, unusualK: 2 });
  });

  it('returns fresh default objects', () => {
    const first = AdvancedMapAnalyticsUrlStateSchema.parse({});
    const second = AdvancedMapAnalyticsUrlStateSchema.parse({});
    expect(first.analysisReport).not.toBe(second.analysisReport);
    expect(first.analysisReport.sections).not.toBe(second.analysisReport.sections);
  });
});

describe('AdvancedMapAnalyticsUrlStateSchema', () => {
  it.each(['line-items-aggregated-yearly', 'commitments-analytics'] as const)('includes councils and halls in new %s maps', (type) => {
    const series = createDefaultAdvancedMapAnalyticsSeries(type);
    if (series.type !== 'line-items-aggregated-yearly' && series.type !== 'commitments-analytics') throw new Error('Expected financial series');
    expect(series.filter.is_territorial_executive).toBe(true);
    expect(series.filter.is_uat).toBeUndefined();
  });

  it('round-trips county geometry and rejects unknown boundary types', () => {
    const state = AdvancedMapAnalyticsUrlStateSchema.parse({ mapViewType: 'County' });
    expect(AdvancedMapAnalyticsUrlStateSchema.parse(JSON.parse(JSON.stringify(state))).mapViewType).toBe('County');
    expect(AdvancedMapAnalyticsUrlStateSchema.safeParse({ mapViewType: 'Region' }).success).toBe(false);
  });

  it('defaults to an empty state', () => {
    const parsed = AdvancedMapAnalyticsUrlStateSchema.parse({});

    expect(parsed.version).toBe(ADVANCED_MAP_ANALYTICS_VERSION);
    expect(parsed.series).toEqual([]);
    expect(parsed.activeSeriesId).toBeUndefined();
    expect(parsed.groupWorkspaces).toEqual([]);
    expect(parsed.activeGroupWorkspaceId).toBeUndefined();
    expect(parsed.valueFilters.rules).toEqual([]);
    expect(parsed.activeView).toBe('map');
    expect(parsed.mapViewType).toBe('UAT');
    expect(parsed.analyticsWidgets).toEqual(createDefaultAdvancedMapAnalyticsWidgets());
    expect(parsed.mapName).toBe('Untitled map');
    expect(parsed.mapLayers).toEqual({
      countyBoundaries: true,
      roads: false,
      populationGrid: false,
    });
    expect(parsed.seriesPanelCollapsed).toBe(false);
    expect(parsed.configPanelCollapsed).toBe(false);
    expect(parsed.valueFiltersPanelCollapsed).toBe(false);
    expect(parsed.binsPanelCollapsed).toBe(false);
    expect(parsed.binsPresets).toEqual([]);
    expect(parsed.activeBinPresetId).toBeUndefined();
    expect(parsed.tableBinFiltersByPresetId).toEqual({});
  });

  it('retries id generation when candidate id already exists', () => {
    const randomUuidSpy = vi.spyOn(globalThis.crypto, 'randomUUID')
      .mockReturnValueOnce('abc12300-0000-4000-8000-000000000000')
      .mockReturnValueOnce('def45600-0000-4000-8000-000000000000');

    const id = createUniqueAdvancedMapAnalyticsId(['abc123']);
    expect(id).toBe('def456');

    randomUuidSpy.mockRestore();
  });

  it('migrates legacy county boundary state into map layer options', () => {
    const parsed = AdvancedMapAnalyticsUrlStateSchema.parse({
      showCountyBoundaries: false,
    });

    expect(parsed.mapLayers).toEqual({
      countyBoundaries: false,
      roads: false,
      populationGrid: false,
    });
    expect('showCountyBoundaries' in parsed).toBe(false);
  });

  it('uses legacy county boundary state when new map layers are partial', () => {
    const parsed = AdvancedMapAnalyticsUrlStateSchema.parse({
      showCountyBoundaries: false,
      mapLayers: {
        roads: true,
      },
    });

    expect(parsed.mapLayers).toEqual({
      countyBoundaries: false,
      roads: true,
      populationGrid: false,
    });
  });

  it('supports serialize/parse round-trip with multiple series and bins presets', () => {
    const baseSeries = createDefaultAdvancedMapAnalyticsSeries('line-items-aggregated-yearly');
    const calcSeries = createDefaultAdvancedMapAnalyticsSeries('aggregated-series-calculation');
    const firstPreset = createDefaultAdvancedMapAnalyticsBinsPreset('Preset 1');
    const firstPresetFirstBin = AdvancedMapAnalyticsBinSchema.parse({
      min: 0,
      max: null,
      label: '>= 0',
      color: '#fee08b',
      disabled: true,
    });
    firstPreset.config.bins = [
      firstPresetFirstBin,
    ];
    const secondPreset = createDefaultAdvancedMapAnalyticsBinsPreset('Preset 2');
    const secondPresetFirstBin = AdvancedMapAnalyticsBinSchema.parse({
      min: 0,
      max: 1000,
      label: '0 - 1.000',
      color: '#fee08b',
    });
    const secondPresetSecondBin = AdvancedMapAnalyticsBinSchema.parse({
      min: 1000,
      max: null,
      label: '>= 1.000',
      color: '#f46d43',
    });
    secondPreset.config.bins = [
      secondPresetFirstBin,
      secondPresetSecondBin,
    ];
    firstPreset.config.title = 'Revenue bands';
    secondPreset.config.showBinLabelOnLegend = false;
    secondPreset.config.defaultBinCount = 7;
    const firstValueRule = createDefaultAdvancedMapAnalyticsValueFilterRule();
    firstValueRule.operator = 'lt';
    firstValueRule.value = 0;
    const secondValueRule = createDefaultAdvancedMapAnalyticsValueFilterRule();
    secondValueRule.operator = 'between';
    secondValueRule.value = 1000;
    secondValueRule.secondValue = 2000;
    secondValueRule.joinWithPrevious = 'OR';
    secondValueRule.seriesRef = {
      mode: 'series',
      seriesId: baseSeries.id,
    };
    secondValueRule.enabled = false;
    const analyticsWidgets = createDefaultAdvancedMapAnalyticsWidgets().map((widget) => {
      if (widget.key === 'distribution') {
        return {
          ...widget,
          enabled: false,
          binCount: 20,
          seriesId: calcSeries.id,
          viewMode: 'table' as const,
        };
      }

      if (widget.key === 'outliers') {
        return {
          ...widget,
          iqrMultiplier: 2.2,
          limit: 5,
          seriesId: calcSeries.id,
          viewMode: 'chart' as const,
        };
      }

      if (widget.key === 'series_coverage') {
        return {
          ...widget,
          showCoveragePercent: false,
        };
      }

      return widget;
    });

    const state = AdvancedMapAnalyticsUrlStateSchema.parse({
      series: [baseSeries, calcSeries],
      activeSeriesId: calcSeries.id,
      groupWorkspaces: [
        {
          id: 'county',
          key: 'county',
          label: 'County',
          groups: [
            {
              id: 'county:CJ',
              memberSirutaCodes: ['1001', '1002'],
              primarySirutaCode: '1001',
            },
          ],
        },
      ],
      activeGroupWorkspaceId: 'county',
      valueFilters: {
        rules: [firstValueRule, secondValueRule],
      },
      activeView: 'table',
      analyticsWidgets,
      mapName: 'Custom map',
      mapLayers: {
        countyBoundaries: false,
        roads: true,
        populationGrid: true,
      },
      seriesPanelCollapsed: true,
      configPanelCollapsed: true,
      valueFiltersPanelCollapsed: true,
      binsPanelCollapsed: true,
      binsPresets: [firstPreset, secondPreset],
      activeBinPresetId: secondPreset.id,
      tableBinFiltersByPresetId: {
        [firstPreset.id]: [firstPresetFirstBin.id, 'NO_DATA'],
        [secondPreset.id]: [secondPresetSecondBin.id],
      },
      mapCenter: [45.1, 24.8],
      mapZoom: 7.2,
    });

    const serialized = JSON.stringify(state);
    const roundTripped = AdvancedMapAnalyticsUrlStateSchema.parse(JSON.parse(serialized));

    expect(roundTripped).toEqual(state);
    expect(roundTripped.groupWorkspaces[0]?.groups[0]?.memberSirutaCodes).toEqual(['1001', '1002']);
    expect(roundTripped.activeGroupWorkspaceId).toBe('county');
    expect(roundTripped.mapLayers).toEqual({
      countyBoundaries: false,
      roads: true,
      populationGrid: true,
    });
    expect(roundTripped.binsPresets[0]?.config.title).toBe('Revenue bands');
    expect(roundTripped.valueFilters.rules[1]?.joinWithPrevious).toBe('OR');
    expect(roundTripped.analyticsWidgets).toEqual(analyticsWidgets);
  });

  it('supports grouped value series configuration', () => {
    const parsed = MapGroupedValueSeriesConfigurationSchema.parse({
      id: 'grouped-series',
      type: 'map-grouped-value-series',
      label: 'Spending by county',
      sourceSeriesId: 'spending',
      groupWorkspaceId: 'county',
      aggregation: 'sum',
    });

    expect(parsed).toMatchObject({
      id: 'grouped-series',
      type: 'map-grouped-value-series',
      sourceSeriesId: 'spending',
      groupWorkspaceId: 'county',
      aggregation: 'sum',
    });
  });

  it('migrates legacy grouping field names into group workspace fields', () => {
    const parsed = AdvancedMapAnalyticsUrlStateSchema.parse({
      series: [
        {
          id: 'grouped-series',
          type: 'map-grouped-value-series',
          label: 'Grouped legacy series',
          sourceSeriesId: 'source-series',
          groupingId: 'legacy-groups',
          aggregation: 'sum',
        },
        {
          id: 'source-series',
          type: 'line-items-aggregated-yearly',
          label: 'Legacy scoped source',
          groupingId: 'legacy-groups',
        },
      ],
      groupings: [
        {
          id: 'legacy-groups',
          key: 'manual',
          label: 'Legacy groups',
          groups: [
            {
              id: 'grp_1',
              memberSirutaCodes: ['1001'],
            },
          ],
        },
      ],
      activeGroupingId: 'legacy-groups',
    });

    expect(parsed.groupWorkspaces[0]?.id).toBe('legacy-groups');
    expect(parsed.activeGroupWorkspaceId).toBe('legacy-groups');
    expect(parsed.series[0]?.groupWorkspaceId).toBe('legacy-groups');
    expect(parsed.series[1]?.groupWorkspaceId).toBe('legacy-groups');
  });

  it('migrates direct legacy grouped value series grouping ids', () => {
    const parsed = MapGroupedValueSeriesConfigurationSchema.parse({
      id: 'grouped-series',
      type: 'map-grouped-value-series',
      label: 'Spending by county',
      sourceSeriesId: 'spending',
      groupingId: 'county',
      aggregation: 'sum',
    });

    expect(parsed.groupWorkspaceId).toBe('county');
  });

  it('preserves optional series grouping scope and granularity', () => {
    const parsed = AdvancedMapAnalyticsUrlStateSchema.parse({
      series: [
        {
          id: 'county-spending',
          type: 'line-items-aggregated-yearly',
          label: 'County spending',
          groupWorkspaceId: 'county',
          granularity: 'county',
        },
      ],
      groupWorkspaces: [
        {
          id: 'county',
          key: 'county',
          label: 'County',
          granularity: 'county',
          groups: [],
        },
      ],
      activeGroupWorkspaceId: 'county',
    });

    expect(parsed.series[0]).toMatchObject({
      id: 'county-spending',
      groupWorkspaceId: 'county',
      granularity: 'county',
    });
    expect(parsed.groupWorkspaces[0]).toMatchObject({
      id: 'county',
      granularity: 'county',
    });
  });

  it('rejects duplicate or overlapping grouping members', () => {
    expect(() =>
      MapGroupWorkspaceSchema.parse({
        id: 'county',
        key: 'county',
        groups: [
          { id: 'county:CJ', memberSirutaCodes: ['1001', '1002'] },
          { id: 'county:B', memberSirutaCodes: ['1002'] },
        ],
      })
    ).toThrow();

    expect(() =>
      MapGroupWorkspaceSchema.parse({
        id: 'county',
        key: 'county',
        groups: [
          { id: 'county:CJ', memberSirutaCodes: ['1001'] },
          { id: 'county:CJ', memberSirutaCodes: ['1002'] },
        ],
      })
    ).toThrow();
  });

  it('normalizes analytics widgets by deduping keys and filling missing defaults', () => {
    const parsed = AdvancedMapAnalyticsUrlStateSchema.parse({
      analyticsWidgets: [
        { key: 'distribution', enabled: false, binCount: 17, seriesId: 'series-custom' },
        { key: 'series_coverage', enabled: true, showCoveragePercent: false },
        { key: 'distribution', enabled: true, binCount: 3 },
        { key: 'outliers', enabled: true, method: 'iqr', iqrMultiplier: 2, limit: 4 },
        { key: 'invalid_widget' },
      ],
    });

    expect(parsed.analyticsWidgets).toHaveLength(4);
    expect(parsed.analyticsWidgets.map((widget) => widget.key)).toEqual([
      'distribution',
      'series_coverage',
      'outliers',
      'series_totals',
    ]);
    expect(parsed.analyticsWidgets[0]).toMatchObject({
      key: 'distribution',
      enabled: false,
      binCount: 17,
      seriesId: 'series-custom',
    });
    expect(parsed.analyticsWidgets[1]).toMatchObject({
      key: 'series_coverage',
      showCoveragePercent: false,
    });
    expect(parsed.analyticsWidgets[2]).toMatchObject({
      key: 'outliers',
      method: 'iqr',
      iqrMultiplier: 2,
      limit: 4,
    });
    expect(parsed.analyticsWidgets[3]).toMatchObject({
      key: 'series_totals',
      enabled: true,
    });
  });

  it('supports threshold and stats rules round-trip', () => {
    const thresholdRule = createDefaultAdvancedMapAnalyticsValueFilterRule();
    thresholdRule.operator = 'lt';
    thresholdRule.value = 0;

    const statsRule = createDefaultAdvancedMapAnalyticsStatsValueFilterRule('rank');
    statsRule.joinWithPrevious = 'OR';
    statsRule.direction = 'top';
    statsRule.count = 25;

    const parsed = AdvancedMapAnalyticsUrlStateSchema.parse({
      valueFilters: {
        rules: [thresholdRule, statsRule],
      },
    });

    const serialized = JSON.stringify(parsed);
    const roundTripped = AdvancedMapAnalyticsUrlStateSchema.parse(JSON.parse(serialized));

    expect(roundTripped.valueFilters.rules[0]?.kind).toBe('threshold');
    expect(roundTripped.valueFilters.rules[1]?.kind).toBe('stats');
    expect(roundTripped.valueFilters.rules[1]).toMatchObject({
      statsType: 'rank',
      direction: 'top',
      count: 25,
    });
  });

  it('rejects value filters rules without explicit kind', () => {
    const invalidRule = {
      ...createDefaultAdvancedMapAnalyticsValueFilterRule(),
      kind: undefined,
      operator: 'gt',
      value: 5,
    };

    expect(() =>
      AdvancedMapAnalyticsUrlStateSchema.parse({
        valueFilters: {
          rules: [invalidRule],
        },
      })
    ).toThrow();
  });

  it('rejects legacy value filter combinator shape', () => {
    expect(() =>
      AdvancedMapAnalyticsUrlStateSchema.parse({
        valueFilters: {
          combinator: 'OR',
          rules: [createDefaultAdvancedMapAnalyticsValueFilterRule()],
        },
      })
    ).toThrow();
  });

  it('defaults distribution viewMode to chart and outliers viewMode to table', () => {
    const widgets = createDefaultAdvancedMapAnalyticsWidgets();
    const distribution = widgets.find((widget) => widget.key === 'distribution');
    const outliers = widgets.find((widget) => widget.key === 'outliers');

    expect(distribution).toBeDefined();
    expect(outliers).toBeDefined();
    if (distribution?.key === 'distribution') {
      expect(distribution.viewMode).toBe('chart');
      expect(distribution.binMethod).toBe('log');
    }
    if (outliers?.key === 'outliers') {
      expect(outliers.viewMode).toBe('table');
    }
  });

  it('round-trips viewMode values through parse', () => {
    const widgets = createDefaultAdvancedMapAnalyticsWidgets().map((widget) => {
      if (widget.key === 'distribution') {
        return { ...widget, viewMode: 'table' as const };
      }
      if (widget.key === 'outliers') {
        return { ...widget, viewMode: 'chart' as const };
      }
      return widget;
    });

    const state = AdvancedMapAnalyticsUrlStateSchema.parse({ analyticsWidgets: widgets });
    const serialized = JSON.stringify(state);
    const roundTripped = AdvancedMapAnalyticsUrlStateSchema.parse(JSON.parse(serialized));

    const distribution = roundTripped.analyticsWidgets.find((widget) => widget.key === 'distribution');
    const outliers = roundTripped.analyticsWidgets.find((widget) => widget.key === 'outliers');

    if (distribution?.key === 'distribution') {
      expect(distribution.viewMode).toBe('table');
    }
    if (outliers?.key === 'outliers') {
      expect(outliers.viewMode).toBe('chart');
    }
  });

  it('rejects unsupported schema versions', () => {
    expect(() =>
      AdvancedMapAnalyticsUrlStateSchema.parse({
        version: ADVANCED_MAP_ANALYTICS_VERSION + 1,
      })
    ).toThrow();
  });

  it('rejects invalid threshold parameters', () => {
    const invalidRule = createDefaultAdvancedMapAnalyticsValueFilterRule();
    invalidRule.operator = 'between';
    invalidRule.value = 1;
    invalidRule.secondValue = undefined;

    expect(() =>
      AdvancedMapAnalyticsUrlStateSchema.parse({
        valueFilters: {
          rules: [invalidRule],
        },
      })
    ).toThrow();
  });

  it('rejects invalid map viewport values', () => {
    expect(() =>
      AdvancedMapAnalyticsUrlStateSchema.parse({
        mapCenter: [120, 30],
      })
    ).toThrow();

    expect(() =>
      AdvancedMapAnalyticsUrlStateSchema.parse({
        mapZoom: 25,
      })
    ).toThrow();
  });

  it('defaults INS series unit to empty string', () => {
    const insSeries = createDefaultAdvancedMapAnalyticsSeries('ins-series');
    if (insSeries.type !== 'ins-series') {
      throw new Error('Expected ins-series default');
    }

    expect(insSeries.unit).toBe('');
  });

  it('starts a population layer on a year with data, also in January, when the new year has none yet', () => {
    vi.setSystemTime(new Date('2027-01-04T10:00:00Z'));
    expect(createDefaultAdvancedMapAnalyticsSeries('geojson-dataset-series')).toMatchObject({ datasetKey: 'annualPopulation', year: 2026 });
    vi.useRealTimers();
  });

  it('supports geojson dataset series defaults', () => {
    const geojsonSeries = createDefaultAdvancedMapAnalyticsSeries('geojson-dataset-series');
    if (geojsonSeries.type !== 'geojson-dataset-series') {
      throw new Error('Expected geojson-dataset-series default');
    }

    expect(geojsonSeries.datasetKey).toBe('annualPopulation');
    expect(geojsonSeries.label).toBe('GeoJSON dataset');
    expect(geojsonSeries.unit).toBe('');
    expect(geojsonSeries.countyFilterIds).toEqual([]);
    expect(geojsonSeries.regionFilterIds).toEqual([]);
  });

  it('round-trips each geojson population dataset key', () => {
    const series = GEOJSON_POPULATION_DATASET_KEYS.map((datasetKey, index) => ({
      ...createDefaultAdvancedMapAnalyticsSeries('geojson-dataset-series'),
      id: `geojson-population-${index}`,
      datasetKey,
    }));

    const state = AdvancedMapAnalyticsUrlStateSchema.parse({
      series,
      activeView: 'table',
    });

    const serialized = JSON.stringify(state);
    const roundTripped = AdvancedMapAnalyticsUrlStateSchema.parse(JSON.parse(serialized));

    expect(roundTripped.series).toHaveLength(series.length);
    expect(roundTripped.series.every((entry) => entry.type === 'geojson-dataset-series')).toBe(true);
    expect(
      roundTripped.series
        .filter((entry) => entry.type === 'geojson-dataset-series')
        .map((entry) => entry.datasetKey)
        .sort((left, right) => left.localeCompare(right))
    ).toEqual([...GEOJSON_POPULATION_DATASET_KEYS].sort((left, right) => left.localeCompare(right)));
  });

  it('accepts uploaded dataset series when exactly one dataset reference is present', () => {
    const uploadedDatasetSeries = UploadedMapDatasetSeriesConfigurationSchema.parse({
      id: 'uploaded-series-1',
      type: 'uploaded-map-dataset',
      datasetId: '8d2f8f2b-f8d9-4a9f-86e1-5c4fb4f0b68b',
      label: 'Uploaded dataset',
    });

    const parsed = AdvancedMapAnalyticsUrlStateSchema.parse({
      series: [uploadedDatasetSeries],
      activeSeriesId: uploadedDatasetSeries.id,
    });

    expect(parsed.series[0]).toMatchObject({
      type: 'uploaded-map-dataset',
      datasetId: '8d2f8f2b-f8d9-4a9f-86e1-5c4fb4f0b68b',
    });
  });

  it('rejects uploaded dataset series without a dataset reference', () => {
    expect(() =>
      UploadedMapDatasetSeriesConfigurationSchema.parse({
        id: 'uploaded-series-1',
        type: 'uploaded-map-dataset',
        label: 'Broken uploaded dataset',
      })
    ).toThrow();
  });

  it('rejects uploaded dataset series with both dataset references', () => {
    expect(() =>
      UploadedMapDatasetSeriesConfigurationSchema.parse({
        id: 'uploaded-series-1',
        type: 'uploaded-map-dataset',
        label: 'Broken uploaded dataset',
        datasetId: '8d2f8f2b-f8d9-4a9f-86e1-5c4fb4f0b68b',
        datasetPublicId: '2dd2fc76-8481-4706-a8f4-39d8f4d37f77',
      })
    ).toThrow();
  });
});
