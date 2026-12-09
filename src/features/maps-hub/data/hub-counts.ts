import { useCallback, useMemo, useSyncExternalStore } from 'react';
import { useQueryClient, type InfiniteData, type QueryClient } from '@tanstack/react-query';

import { useOptionalUser } from '@/lib/auth';
import type { AdvancedMapDatasetConnection } from '@/features/advanced-map-datasets/api/schemas';
import type { AdvancedMapAnalyticsMapSummary } from '@/features/advanced-map-analytics/api/schemas';
import { advancedMapDatasetsKeys } from '@/features/advanced-map-datasets/hooks/use-advanced-map-datasets';
import { advancedMapAnalyticsMapsQueryOptions } from '@/features/advanced-map-analytics/hooks/use-advanced-map-analytics';

export interface CachedHubCounts {
  readonly maps: number | null;
  readonly series: number | null;
  readonly publicSeries: number | null;
}

type CountReader = (queryClient: QueryClient, userId: string | null) => number | null;

function totalOf(queryClient: QueryClient, queryKey: readonly unknown[]): number | null {
  return queryClient.getQueryData<InfiniteData<AdvancedMapDatasetConnection>>(queryKey)?.pages[0]?.pageInfo.totalCount ?? null;
}

const readMaps: CountReader = (queryClient, userId) =>
  userId === null
    ? null
    : queryClient.getQueryData<AdvancedMapAnalyticsMapSummary[]>(advancedMapAnalyticsMapsQueryOptions(userId).queryKey)?.length ?? null;

const readSeries: CountReader = (queryClient, userId) =>
  userId === null ? null : totalOf(queryClient, advancedMapDatasetsKeys.ownerPages(userId));

const readPublicSeries: CountReader = (queryClient) => totalOf(queryClient, advancedMapDatasetsKeys.publicPages());

const serverCount = () => null;

function useCachedCount(queryClient: QueryClient, userId: string | null, read: CountReader): number | null {
  const subscribe = useCallback((onChange: () => void) => queryClient.getQueryCache().subscribe(onChange), [queryClient]);
  const getSnapshot = useCallback(() => read(queryClient, userId), [queryClient, userId, read]);
  return useSyncExternalStore(subscribe, getSnapshot, serverCount);
}

/**
 * The hub's tab counts, read only from lists already in the query cache: this
 * never starts a request. Each account's lists are cached under its own key, so
 * another account in the same browser never sees the previous one's counts. The
 * maps list is dropped once nothing shows it (`gcTime: 0`), so its count shows
 * only while the maps tab is open.
 */
export function useCachedHubCounts(): CachedHubCounts {
  const queryClient = useQueryClient();
  const userId = useOptionalUser()?.id ?? null;
  const maps = useCachedCount(queryClient, userId, readMaps);
  const series = useCachedCount(queryClient, userId, readSeries);
  const publicSeries = useCachedCount(queryClient, userId, readPublicSeries);
  return useMemo(() => ({ maps, series, publicSeries }), [maps, series, publicSeries]);
}
