import { z } from 'zod';
import {
  ADVANCED_MAP_ANALYTICS_VERSION,
  AdvancedMapAnalyticsUrlStateSchema,
  type AdvancedMapAnalyticsUrlState,
} from '@/schemas/advanced-map-analytics';

const MapConfigTransferEnvelopeSchema = z.object({
  type: z.literal('advanced-map-analytics-config').default('advanced-map-analytics-config'),
  version: z.number().int().default(ADVANCED_MAP_ANALYTICS_VERSION),
  exportedAt: z.string().default(() => new Date().toISOString()),
  mapState: AdvancedMapAnalyticsUrlStateSchema,
  mapDescription: z.string().default(''),
});

const MapConfigTransferImportEnvelopeSchema = z
  .object({
    type: z.literal('advanced-map-analytics-config').optional(),
    version: z.number().int().optional(),
    exportedAt: z.string().optional(),
    mapState: z.unknown(),
    mapDescription: z.string().optional(),
  })
  .passthrough();

export type MapConfigTransferEnvelope = z.infer<typeof MapConfigTransferEnvelopeSchema>;

export interface ImportedMapConfig {
  mapState: AdvancedMapAnalyticsUrlState;
  mapDescription: string;
}

const BARE_MAP_STATE_HINT_KEYS = [
  'series',
  'activeSeriesId',
  'groupWorkspaces',
  'activeGroupWorkspaceId',
  'groupings',
  'activeGroupingId',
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

function hasBareMapStateHintKeys(input: unknown): input is Record<string, unknown> {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    return false;
  }

  const inputRecord = input as Record<string, unknown>;
  return BARE_MAP_STATE_HINT_KEYS.some((key) =>
    Object.prototype.hasOwnProperty.call(inputRecord, key)
  );
}

export function createMapConfigTransferEnvelope(input: ImportedMapConfig): MapConfigTransferEnvelope {
  return MapConfigTransferEnvelopeSchema.parse({
    mapState: input.mapState,
    mapDescription: input.mapDescription,
  });
}

export function parseMapConfigTransferInput(input: unknown): ImportedMapConfig | null {
  const inputRecord =
    typeof input === 'object' && input !== null && !Array.isArray(input)
      ? (input as Record<string, unknown>)
      : null;
  const hasWrappedMapState =
    inputRecord !== null && Object.prototype.hasOwnProperty.call(inputRecord, 'mapState');

  let state = input;
  let mapDescription = '';
  if (hasWrappedMapState) {
    const wrapped = MapConfigTransferImportEnvelopeSchema.safeParse(input);
    if (!wrapped.success) return null;
    state = wrapped.data.mapState;
    mapDescription = wrapped.data.mapDescription ?? '';
  }

  if (!hasBareMapStateHintKeys(state)) return null;
  const parsed = AdvancedMapAnalyticsUrlStateSchema.safeParse(state);
  if (!parsed.success) return null;

  // Normalize only the parsed import, including references migrated from legacy groupings.
  const mapState = parsed.data;
  const ids = new Set<string>();
  for (const workspace of mapState.groupWorkspaces) {
    workspace.id = workspace.id.trim();
    if (!workspace.id || ids.has(workspace.id)) return null;
    ids.add(workspace.id);
  }
  if (mapState.activeGroupWorkspaceId !== undefined) {
    mapState.activeGroupWorkspaceId = mapState.activeGroupWorkspaceId.trim();
  }
  for (const series of mapState.series) {
    if (series.groupWorkspaceId !== undefined) series.groupWorkspaceId = series.groupWorkspaceId.trim();
  }
  return { mapState, mapDescription };
}
