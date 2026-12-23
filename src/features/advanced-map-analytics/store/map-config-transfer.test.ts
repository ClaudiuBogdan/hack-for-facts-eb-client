import { describe, expect, it } from 'vitest';
import { AdvancedMapAnalyticsUrlStateSchema } from '@/schemas/advanced-map-analytics';
import { createUploadedMapDatasetSeries } from '@/features/advanced-map-analytics/uploaded-map-dataset';
import {
  createMapConfigTransferEnvelope,
  parseMapConfigTransferInput,
} from '@/features/advanced-map-analytics/store/map-config-transfer';

describe('map-config-transfer', () => {
  it('parses wrapped map configuration payloads', () => {
    const mapState = AdvancedMapAnalyticsUrlStateSchema.parse({
      mapName: 'Wrapped import',
      activeView: 'table',
      mapViewType: 'County',
    });
    const wrappedPayload = createMapConfigTransferEnvelope({
      mapState,
      mapDescription: 'Wrapped description',
    });

    const parsed = parseMapConfigTransferInput(wrappedPayload);

    expect(parsed).toEqual({
      mapState,
      mapDescription: 'Wrapped description',
    });
  });

  it('parses bare map state payloads when they include map keys', () => {
    const parsed = parseMapConfigTransferInput({
      mapName: 'Bare import',
      activeView: 'table',
    });

    expect(parsed).not.toBeNull();
    expect(parsed?.mapState.mapName).toBe('Bare import');
    expect(parsed?.mapState.activeView).toBe('table');
    expect(parsed?.mapDescription).toBe('');
  });

  it('parses bare map layer options', () => {
    const parsed = parseMapConfigTransferInput({
      mapLayers: {
        countyBoundaries: false,
        roads: true,
        populationGrid: true,
      },
    });

    expect(parsed?.mapState.mapLayers).toEqual({
      countyBoundaries: false,
      roads: true,
      populationGrid: true,
    });
  });

  it('migrates bare legacy county boundary options', () => {
    const parsed = parseMapConfigTransferInput({
      showCountyBoundaries: false,
    });

    expect(parsed?.mapState.mapLayers.countyBoundaries).toBe(false);
  });

  it('accepts bare legacy grouping map state payloads', () => {
    const parsed = parseMapConfigTransferInput({
      mapName: 'Legacy grouping import',
      activeGroupingId: 'legacy-groups',
      groupings: [
        {
          id: 'legacy-groups',
          key: 'manual',
          label: 'Legacy groups',
          groups: [],
        },
      ],
    });

    expect(parsed).not.toBeNull();
    expect(parsed?.mapState.groupWorkspaces[0]?.id).toBe('legacy-groups');
    expect(parsed?.mapState.activeGroupWorkspaceId).toBe('legacy-groups');
  });

  it.each(['bare', 'wrapped'])('normalizes workspace ids and rejects blank or duplicate ids in %s imports', (format) => {
    const parse = (...ids: string[]) => {
      const mapState = {
        groupWorkspaces: ids.map((id) => ({ id, key: 'manual' })),
        activeGroupWorkspaceId: ' w ',
        series: [{ type: 'geojson-dataset-series', groupWorkspaceId: ' w' }],
      };
      return parseMapConfigTransferInput(format === 'bare' ? mapState : { mapState });
    };

    expect(parse('w ')?.mapState).toMatchObject({
      groupWorkspaces: [{ id: 'w' }],
      activeGroupWorkspaceId: 'w',
      series: [{ groupWorkspaceId: 'w' }],
    });
    expect(parse('  ')).toBeNull();
    expect(parse('w', ' w ')).toBeNull();
  });

  it('round-trips the analysis report settings through export and import', () => {
    const analysisReport = {
      defaultSeriesId: 'series-a',
      defaultVersusId: 'series-b',
      unusualK: 2,
      sections: { distribution: true, unusual: false, groups: true, relations: false },
    };
    const mapState = AdvancedMapAnalyticsUrlStateSchema.parse({ mapName: 'Report settings', analysisReport });
    const exported = JSON.parse(JSON.stringify(createMapConfigTransferEnvelope({ mapState, mapDescription: '' })));

    const parsed = parseMapConfigTransferInput(exported);

    expect(parsed?.mapState.analysisReport).toEqual(analysisReport);
    expect(parsed?.mapState).toEqual(mapState);
  });

  it('accepts a bare state that holds only analysis report settings', () => {
    const parsed = parseMapConfigTransferInput({ analysisReport: { unusualK: 1.5 } });

    expect(parsed?.mapState.analysisReport.unusualK).toBe(1.5);
  });

  it('imports old exports without analysis report settings, seeding the default series from the old widgets', () => {
    const parsed = parseMapConfigTransferInput({
      type: 'advanced-map-analytics-config',
      version: 1,
      mapState: {
        mapName: 'Old export',
        analyticsWidgets: [{ key: 'distribution', enabled: true, seriesId: 'series-a' }],
      },
    });

    expect(parsed?.mapState.analysisReport).toEqual({
      defaultSeriesId: 'series-a',
      unusualK: 3,
      sections: { distribution: true, unusual: true, groups: true, relations: true },
    });
  });

  it('rejects unrelated JSON objects', () => {
    expect(parseMapConfigTransferInput({ foo: 'bar' })).toBeNull();
  });

  it('rejects malformed wrapped payloads', () => {
    expect(
      parseMapConfigTransferInput({
        type: 'advanced-map-analytics-config',
        mapState: { invalid: true },
      })
    ).toBeNull();
  });

  it('round-trips uploaded dataset series in wrapped payloads', () => {
    const uploadedDatasetSeries = createUploadedMapDatasetSeries(
      {
        title: 'Uploaded population',
        description: 'Uploaded dataset',
        unit: 'inhabitants',
      },
      {
        source: 'public',
        datasetPublicId: '2dd2fc76-8481-4706-a8f4-39d8f4d37f77',
      },
      {
        id: 'uploaded-series-1',
      }
    );
    const mapState = AdvancedMapAnalyticsUrlStateSchema.parse({
      mapName: 'Uploaded dataset map',
      activeSeriesId: uploadedDatasetSeries.id,
      series: [uploadedDatasetSeries],
    });

    const wrappedPayload = createMapConfigTransferEnvelope({
      mapState,
      mapDescription: 'Wrapped description',
    });

    const parsed = parseMapConfigTransferInput(wrappedPayload);

    expect(parsed).toEqual({
      mapState,
      mapDescription: 'Wrapped description',
    });
  });
});
