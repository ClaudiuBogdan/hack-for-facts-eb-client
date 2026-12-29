import { onlineManager, type QueryClient } from '@tanstack/react-query';
import { fetchPublicMapPayload } from '@/features/advanced-map-analytics/api/advanced-map-analytics-transport';

/**
 * A public map's read started by its route at the click (or a hover), handed
 * to the page's query, which decodes it with code that arrives with the page:
 * the route, which every page evaluates, carries no decoder
 * (docs/route-contracts.md).
 *
 * It is a handoff, not a cache: the page's query takes a read once, and only
 * one younger than `HANDOFF_MS`; any other fetch of the query (a retry, a
 * refetch, a read after a save) asks the network itself. So the query keeps
 * its own retries, freshness and invalidation, with one request for a visit.
 * A read nobody takes is aborted and forgotten after `HANDOFF_MS`, so an
 * abandoned hover holds neither a connection nor a payload. The window decides
 * whether a read can be taken; the map's freshness starts when decoding
 * succeeds, so it can stay fresh up to `HANDOFF_MS` longer than its response.
 */
const HANDOFF_MS = 15_000;

/** The decoded map's query key (`advancedMapAnalyticsKeys.public`), here so the route can read it without the hooks. */
export function publicMapQueryKey(publicId: string) {
  return ['advanced-map-analytics', 'public', publicId] as const;
}

/**
 * A map the API answered 404 for is gone until a read of it succeeds again (Astra r2 1): a later failure of another kind
 * (a 503 while the reader comes back) keeps it gone, so the copy the cache still holds is never shown again. The query
 * function marks such a failure (`keepPublicMapGone`); the page and the route read it (`isPublicMapGone`).
 */
const goneErrors = new WeakSet<object>();

/** Whether a public read's error says the map is gone: the API's 404, or a later failure while the 404 still stood. */
export function isPublicMapGone(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  return ('status' in error && error.status === 404) || goneErrors.has(error);
}

/** The query function's failure, marked gone when the map was gone before it (`previous`, the query's last error). */
export function keepPublicMapGone(error: unknown, previous: unknown): unknown {
  if (typeof error === 'object' && error !== null && isPublicMapGone(previous)) goneErrors.add(error);
  return error;
}

/** How long a decoded public map stays fresh (its query's `staleTime`). */
export const PUBLIC_MAP_STALE_MS = 60_000;

/** The page's loader waits 2 s for the map: slow figures leave it the time to show the title. */
const FIGURES_WAIT_MS = 1_500;

/**
 * The map page's own read. The first one does not wait for slow figures: the map comes without them, and the page asks
 * for them itself. A map the page already has is read again whole, so it never loses the figures it shows.
 */
export function readPublicMapForPage(queryClient: QueryClient, publicId: string, signal?: AbortSignal): Promise<unknown> {
  return fetchPublicMapPayload(publicId, { signal, figuresWaitMs: hasPublicMap(queryClient, publicId) ? undefined : FIGURES_WAIT_MS });
}

/** Whether the page already has the map: a new read of it must be whole, or the map it has stays. */
export function hasPublicMap(queryClient: QueryClient, publicId: string): boolean {
  return queryClient.getQueryData(publicMapQueryKey(publicId)) !== undefined;
}

type Read = { readonly payload: Promise<unknown>; readonly startedAt: number; readonly abort: AbortController; readonly timer: ReturnType<typeof setTimeout> };

const reads = new Map<string, Read>();

function discard(publicId: string, read: Read): void {
  clearTimeout(read.timer);
  read.abort.abort();
  if (reads.get(publicId) === read) reads.delete(publicId);
}

/**
 * The answer of the read under way for the map, as the API sent it (not decoded), if one is: the route's browser
 * loader names the page's head from it. Waiting for it does not take it: the page's query still does.
 */
export function pendingPublicMapPayload(publicId: string): Promise<unknown> | undefined {
  return reads.get(publicId)?.payload;
}

/**
 * Start the map's read, unless the page has the map fresh, its query is already
 * fetching or waiting to (a read started now could be taken by a later retry,
 * after it had failed), the browser is offline (the query's own pause and
 * retries govern then), or a read is under way.
 */
export function startPublicMapRead(queryClient: QueryClient, publicId: string): void {
  if (!onlineManager.isOnline()) return;
  const now = Date.now();
  const state = queryClient.getQueryState(publicMapQueryKey(publicId));
  if (state?.fetchStatus && state.fetchStatus !== 'idle') return;
  if (state?.data !== undefined && !state.isInvalidated && now - state.dataUpdatedAt < PUBLIC_MAP_STALE_MS) return;
  const pending = reads.get(publicId);
  if (pending && now - pending.startedAt < HANDOFF_MS) return;
  if (pending) discard(publicId, pending);
  const abort = new AbortController();
  const payload = readPublicMapForPage(queryClient, publicId, abort.signal);
  // A rejection is the page query's to report, if it takes this read.
  payload.catch(() => {});
  const read: Read = { payload, startedAt: now, abort, timer: setTimeout(() => discard(publicId, read), HANDOFF_MS) };
  reads.set(publicId, read);
}

/** The read the route started for this map, at most once and while it is young; otherwise none. */
export function takePublicMapRead(publicId: string): Promise<unknown> | undefined {
  const read = reads.get(publicId);
  if (!read) return undefined;
  reads.delete(publicId);
  clearTimeout(read.timer);
  if (Date.now() - read.startedAt < HANDOFF_MS) return read.payload;
  read.abort.abort();
  return undefined;
}

/** Forget started reads (all, or one map's): a save or a removal makes them out of date. */
export function dropPublicMapReads(publicIds?: readonly string[]): void {
  const ids = !publicIds || publicIds.length === 0 ? [...reads.keys()] : publicIds;
  for (const publicId of ids) {
    const read = reads.get(publicId);
    if (read) discard(publicId, read);
  }
}
