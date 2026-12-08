import { describe, expect, it } from 'vitest';
import {
  hasMapEditorSearchParams,
  MAP_EDITOR_SEARCH_KEYS,
  stripMapEditorSearchParams,
} from '@/features/advanced-map-analytics/map-editor-search';

describe('map-editor-search', () => {
  it('detects map editor search keys in URL search string', () => {
    const searchWithMapKeys = '?currency=EUR&version=1&mapName=Snapshot%20A';
    expect(hasMapEditorSearchParams(searchWithMapKeys)).toBe(true);

    const searchWithGlobalKeysOnly = '?currency=EUR&inflation_adjusted=true';
    expect(hasMapEditorSearchParams(searchWithGlobalKeysOnly)).toBe(false);
  });

  it('leaves the Analysis report reader’s choices alone: they are not a legacy map link', () => {
    // A legacy key replaces the draft with the address's map; the reader's keys must never do that.
    expect(hasMapEditorSearchParams('?aSeries=s1&aVs=s2&aScale=log&aK=2')).toBe(false);
    expect(stripMapEditorSearchParams({ aSeries: 's1', aVs: 's2', aScale: 'log', aK: 2 })).toEqual({
      aSeries: 's1',
      aVs: 's2',
      aScale: 'log',
      aK: 2,
    });
  });

  it('keeps a draft with edits when the address has only `analysisReport` (Astra r1 1): no migration starts', () => {
    // A migration replaces the draft with the address's map; `{}` would be an empty map with default settings.
    expect(hasMapEditorSearchParams('?analysisReport=%7B%7D')).toBe(false);
    expect(hasMapEditorSearchParams('?currency=EUR&analysisReport=%7B%7D&aSeries=s1')).toBe(false);
    // With a real legacy key it migrates, and `analysisReport` leaves the address with the rest.
    expect(hasMapEditorSearchParams('?analysisReport=%7B%7D&series=%5B%5D')).toBe(true);
    expect(stripMapEditorSearchParams({ analysisReport: {}, series: [], currency: 'EUR' })).toEqual({ currency: 'EUR' });
  });

  it('strips only map editor keys and keeps global keys', () => {
    const originalSearch: Record<string, unknown> = {
      currency: 'EUR',
      inflation_adjusted: true,
      mapName: 'Snapshot A',
      mapLayers: { countyBoundaries: false, roads: true, populationGrid: true },
      showCountyBoundaries: false,
      activeView: 'table',
      analyticsWidgets: [{ key: 'series_totals', enabled: true }],
      analysisReport: { unusualK: 2 },
      mapCenter: [46.5, 24.5],
      mapZoom: 9,
    };

    const strippedSearch = stripMapEditorSearchParams(originalSearch);

    expect(strippedSearch).toEqual({
      currency: 'EUR',
      inflation_adjusted: true,
    });

    for (const key of MAP_EDITOR_SEARCH_KEYS) {
      expect(strippedSearch[key]).toBeUndefined();
    }
  });
});
