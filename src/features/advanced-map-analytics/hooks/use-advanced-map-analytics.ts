import { useOptionalUser } from '@/lib/auth';
import { queryOptions, useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { dropPublicMapReads, keepPublicMapGone, PUBLIC_MAP_STALE_MS, publicMapQueryKey, takePublicMapRead } from './public-map-read';
import { fetchPublicMapPayload } from '@/features/advanced-map-analytics/api/advanced-map-analytics-transport';
import type { AdvancedMapAnalyticsUrlState } from '@/schemas/advanced-map-analytics';
import {
  createAdvancedMapAnalyticsMap,
  createAdvancedMapAnalyticsSnapshot,
  deleteAdvancedMapAnalyticsMap,
  getAdvancedMapAnalyticsMap,
  getAdvancedMapAnalyticsSnapshot,
  decodePublicMapPayload,
  getPublicAdvancedMapAnalyticsMap,
  listAdvancedMapAnalyticsMaps,
  listAdvancedMapAnalyticsSnapshots,
  updateAdvancedMapAnalyticsMap,
  type AdvancedMapAnalyticsApiError,
} from '@/features/advanced-map-analytics/api/advanced-map-analytics-api';
import type {
  AdvancedMapAnalyticsMapDetail,
  AdvancedMapAnalyticsMapSummary,
  AdvancedMapAnalyticsSnapshot,
  AdvancedMapAnalyticsSnapshotsList,
  AdvancedMapAnalyticsVisibility,
} from '@/features/advanced-map-analytics/api/schemas';

export const advancedMapAnalyticsKeys = {
  maps: ['advanced-map-analytics', 'maps'] as const,
  map: (mapId: string) => ['advanced-map-analytics', 'map', mapId] as const,
  snapshots: (mapId: string, page: number, pageSize: number) =>
    ['advanced-map-analytics', 'snapshots', mapId, page, pageSize] as const,
  public: publicMapQueryKey,
};
const advancedMapAnalyticsPublicPrefixKey = ['advanced-map-analytics', 'public'] as const;

interface SaveSnapshotInput {
  mapId: string;
  mapState: AdvancedMapAnalyticsUrlState;
  title?: string;
  description?: string | null;
  stateAtSave?: AdvancedMapAnalyticsVisibility;
  mapPatch?: {
    title?: string;
    description?: string | null;
    state?: AdvancedMapAnalyticsVisibility;
  };
}

interface CreateMapInput {
  mapState: AdvancedMapAnalyticsUrlState;
  title?: string;
  description?: string | null;
  state?: AdvancedMapAnalyticsVisibility;
}

interface UpdateMapInput {
  mapId: string;
  title?: string;
  description?: string | null;
  state?: AdvancedMapAnalyticsVisibility;
}

function normalizePublicId(value: string | null | undefined): string | undefined {
  if (typeof value !== 'string') {
    return undefined;
  }

  const trimmedValue = value.trim();
  return trimmedValue.length > 0 ? trimmedValue : undefined;
}

function resolveCachedMapPublicId(queryClient: QueryClient, mapId: string): string | undefined {
  const cachedMap = queryClient.getQueriesData<AdvancedMapAnalyticsMapDetail>({ queryKey: advancedMapAnalyticsKeys.map(mapId) }).find(([, value]) => value?.publicId)?.[1];
  return normalizePublicId(cachedMap?.publicId);
}

function uniquePublicIds(...values: Array<string | null | undefined>): string[] {
  const resolvedPublicIds = new Set<string>();

  for (const value of values) {
    const normalizedValue = normalizePublicId(value);
    if (normalizedValue !== undefined) {
      resolvedPublicIds.add(normalizedValue);
    }
  }

  return Array.from(resolvedPublicIds);
}

async function invalidatePublicQueries(queryClient: QueryClient, publicIds: string[]): Promise<void> {
  dropPublicMapReads(publicIds);
  // A read still in flight (an inactive refetch, a first load) would otherwise
  // land after the save with the old snapshot and count as fresh.
  if (publicIds.length === 0) {
    await queryClient.cancelQueries({ queryKey: advancedMapAnalyticsPublicPrefixKey });
    await queryClient.invalidateQueries({ queryKey: advancedMapAnalyticsPublicPrefixKey });
    return;
  }
  await Promise.all(publicIds.map((publicId) => queryClient.cancelQueries({ queryKey: advancedMapAnalyticsKeys.public(publicId) })));

  await Promise.all(
    publicIds.map((publicId) =>
      queryClient.invalidateQueries({ queryKey: advancedMapAnalyticsKeys.public(publicId) })
    )
  );
}

function removePublicQueries(queryClient: QueryClient, publicIds: string[]): void {
  dropPublicMapReads(publicIds);
  if (publicIds.length === 0) {
    queryClient.removeQueries({ queryKey: advancedMapAnalyticsPublicPrefixKey });
    return;
  }

  for (const publicId of publicIds) {
    queryClient.removeQueries({ queryKey: advancedMapAnalyticsKeys.public(publicId) });
  }
}

/** One account's maps, kept only while something shows them (`gcTime: 0`). */
export function advancedMapAnalyticsMapsQueryOptions(userId: string) {
  return queryOptions<AdvancedMapAnalyticsMapSummary[], AdvancedMapAnalyticsApiError>({
    queryKey: [...advancedMapAnalyticsKeys.maps, userId],
    gcTime: 0,
    queryFn: async () => listAdvancedMapAnalyticsMaps(),
    staleTime: 60_000,
  });
}

/** One account's map detail, always read fresh and kept only while shown. */
export function advancedMapAnalyticsMapQueryOptions(mapId: string, userId: string) {
  return queryOptions<AdvancedMapAnalyticsMapDetail, AdvancedMapAnalyticsApiError>({
    queryKey: [...advancedMapAnalyticsKeys.map(mapId), userId],
    gcTime: 0,
    queryFn: async () => getAdvancedMapAnalyticsMap(mapId),
    staleTime: 0,
  });
}

export function useAdvancedMapAnalyticsMapsQuery() {
  const user = useOptionalUser();
  return useQuery({
    ...advancedMapAnalyticsMapsQueryOptions(user?.id ?? 'anonymous'),
    enabled: Boolean(user),
  });
}

export function useAdvancedMapAnalyticsMapQuery(mapId: string, enabled = true) {
  const user = useOptionalUser();
  return useQuery({
    ...advancedMapAnalyticsMapQueryOptions(mapId, user?.id ?? 'anonymous'),
    enabled: enabled && Boolean(user),
  });
}

export function useAdvancedMapAnalyticsSnapshotsQuery(
  mapId: string,
  page = 1,
  pageSize = 20,
  enabled = true
) {
  const user = useOptionalUser();
  return useQuery<AdvancedMapAnalyticsSnapshotsList, AdvancedMapAnalyticsApiError>({
    queryKey: [...advancedMapAnalyticsKeys.snapshots(mapId, page, pageSize), user?.id ?? 'anonymous'],
    gcTime: 0,
    queryFn: async () => listAdvancedMapAnalyticsSnapshots(mapId, { page, pageSize }),
    enabled: enabled && Boolean(user),
    staleTime: 0,
  });
}

export function advancedMapAnalyticsPublicMapQueryOptions(publicId: string) {
  return queryOptions<AdvancedMapAnalyticsMapDetail, AdvancedMapAnalyticsApiError>({
    queryKey: advancedMapAnalyticsKeys.public(publicId),
    // No shapes are warmed here: the public page's route warms what the view it opens reads (Astra 12), and a table or
    // an analysis reads no county shapes.
    queryFn: async ({ client, queryKey }) => {
      try {
        // The server reads and decodes in one go; its render is hydrated as is.
        if (import.meta.env.SSR) return await getPublicAdvancedMapAnalyticsMap(publicId);
        // In the browser the route started this read at the click: the first
        // fetch takes it, so a visit makes one request; a retry or a refetch
        // asks the network again, as any query does.
        return decodePublicMapPayload(await (takePublicMapRead(publicId) ?? fetchPublicMapPayload(publicId)));
      } catch (error) {
        // A map the API said is gone stays gone until a read succeeds: a later
        // failure of another kind does not bring back the copy the cache holds.
        throw keepPublicMapGone(error, client.getQueryState(queryKey)?.error);
      }
    },
    staleTime: PUBLIC_MAP_STALE_MS,
  });
}

export function useAdvancedMapAnalyticsPublicMapQuery(publicId: string, enabled = true) {
  return useQuery<AdvancedMapAnalyticsMapDetail, AdvancedMapAnalyticsApiError>({
    ...advancedMapAnalyticsPublicMapQueryOptions(publicId),
    enabled,
  });
}

export function useCreateAdvancedMapAnalyticsMapMutation() {
  const queryClient = useQueryClient();

  return useMutation<AdvancedMapAnalyticsMapDetail, AdvancedMapAnalyticsApiError, CreateMapInput>({
    mutationFn: async (input) =>
      createAdvancedMapAnalyticsMap({
        title: input.title,
        description: input.description,
        state: input.state,
        schemaVersion: input.mapState.version,
        config: input.mapState,
      }),
    onSuccess: async (createdMap) => {
      // Force the editor route to fetch canonical detail instead of hydrating
      // from a create response that may be missing bundled data or latest snapshot state.
      queryClient.removeQueries({ queryKey: advancedMapAnalyticsKeys.map(createdMap.id) });
      await queryClient.invalidateQueries({ queryKey: advancedMapAnalyticsKeys.maps });
    },
  });
}

export function useUpdateAdvancedMapAnalyticsMapMutation() {
  const queryClient = useQueryClient();

  return useMutation<AdvancedMapAnalyticsMapDetail, AdvancedMapAnalyticsApiError, UpdateMapInput>({
    mutationFn: async (input) =>
      updateAdvancedMapAnalyticsMap(input.mapId, {
        title: input.title,
        description: input.description,
        state: input.state,
      }),
    onSuccess: async (updatedMap) => {
      const cachedPublicId = resolveCachedMapPublicId(queryClient, updatedMap.id);
      // Refetch authenticated detail; mutation responses are not shared account cache seeds.
      const publicIdsToInvalidate = uniquePublicIds(cachedPublicId, updatedMap.publicId);

      // The public map first, not after the owner's refetches: a public read in
      // flight is cancelled at once, before it can land as fresh.
      await Promise.all([
        invalidatePublicQueries(queryClient, publicIdsToInvalidate),
        queryClient.invalidateQueries({ queryKey: advancedMapAnalyticsKeys.maps }),
        queryClient.invalidateQueries({ queryKey: advancedMapAnalyticsKeys.map(updatedMap.id) }),
        queryClient.invalidateQueries({
          queryKey: ['advanced-map-analytics', 'snapshots', updatedMap.id],
        }),
      ]);
    },
  });
}

export function useSaveAdvancedMapAnalyticsSnapshotMutation() {
  const queryClient = useQueryClient();

  return useMutation<AdvancedMapAnalyticsSnapshot, AdvancedMapAnalyticsApiError, SaveSnapshotInput>({
    mutationFn: async (input) =>
      createAdvancedMapAnalyticsSnapshot(input.mapId, {
        title: input.title,
        description: input.description,
        stateAtSave: input.stateAtSave,
        mapPatch: input.mapPatch,
        schemaVersion: input.mapState.version,
        config: input.mapState,
      }),
    onSuccess: async (_savedSnapshot, input) => {
      const publicIdsToInvalidate = uniquePublicIds(resolveCachedMapPublicId(queryClient, input.mapId));

      // The public map first, as in the map update.
      await Promise.all([
        invalidatePublicQueries(queryClient, publicIdsToInvalidate),
        queryClient.invalidateQueries({ queryKey: advancedMapAnalyticsKeys.map(input.mapId) }),
        queryClient.invalidateQueries({
          queryKey: ['advanced-map-analytics', 'snapshots', input.mapId],
        }),
        queryClient.invalidateQueries({ queryKey: advancedMapAnalyticsKeys.maps }),
      ]);
    },
  });
}

export function useDeleteAdvancedMapAnalyticsMapMutation() {
  const queryClient = useQueryClient();

  return useMutation<void, AdvancedMapAnalyticsApiError, { mapId: string }>({
    mutationFn: async ({ mapId }) => deleteAdvancedMapAnalyticsMap(mapId),
    onSuccess: async (_result, input) => {
      const publicIdsToRemove = uniquePublicIds(resolveCachedMapPublicId(queryClient, input.mapId));
      queryClient.removeQueries({ queryKey: advancedMapAnalyticsKeys.map(input.mapId) });
      removePublicQueries(queryClient, publicIdsToRemove);
      await queryClient.invalidateQueries({ queryKey: advancedMapAnalyticsKeys.maps });
    },
  });
}

export async function fetchAdvancedMapAnalyticsSnapshotForRestore(
  mapId: string,
  snapshotId: string
): Promise<AdvancedMapAnalyticsSnapshot> {
  return getAdvancedMapAnalyticsSnapshot(mapId, snapshotId);
}
