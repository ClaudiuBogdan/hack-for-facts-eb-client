export const MAP_EDITOR_SEARCH_KEYS = [
  'version',
  'series',
  'activeSeriesId',
  'valueFilters',
  'activeView',
  'analyticsWidgets',
  'analysisReport',
  'mapName',
  'mapLayers',
  'showCountyBoundaries',
  'seriesPanelCollapsed',
  'configPanelCollapsed',
  'valueFiltersPanelCollapsed',
  'binsPanelCollapsed',
  'binsPresets',
  'activeBinPresetId',
  'tableBinFiltersByPresetId',
  'mapCenter',
  'mapZoom',
] as const;

const MAP_EDITOR_SEARCH_KEY_SET = new Set<string>(MAP_EDITOR_SEARCH_KEYS);

/**
 * The keys an old editor link carried. `analysisReport` is newer than those links: alone it is no map to migrate (its
 * schema defaults would replace the draft), so it never starts a migration, but a migration still strips it.
 */
const LEGACY_EDITOR_SEARCH_KEYS = MAP_EDITOR_SEARCH_KEYS.filter((key) => key !== 'analysisReport');

export function hasMapEditorSearchParams(searchString: string): boolean {
  const params = new URLSearchParams(searchString);
  return LEGACY_EDITOR_SEARCH_KEYS.some((key) => params.has(key));
}

export function stripMapEditorSearchParams(
  search: Record<string, unknown>
): Record<string, unknown> {
  const preservedSearch: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(search)) {
    if (MAP_EDITOR_SEARCH_KEY_SET.has(key)) {
      continue;
    }
    preservedSearch[key] = value;
  }

  return preservedSearch;
}
