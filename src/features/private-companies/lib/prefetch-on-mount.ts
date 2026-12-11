import { DA_QUERY_CACHE } from '@/features/procurement/lib/disclosure-cache'

/**
 * Whether the company page's mount reads a direct-purchase query again (its `refetchOnMount`). The rule is
 * DA_QUERY_CACHE's (`seedStands`, root, 19 November 2026): never while the query holds only the server's seed, and
 * again once it has read for itself. There is one exception, for this page's first mount on its own prefetch.
 *
 * The route's loader starts the page's reads at the click, beside the profile. The page mounts only once the
 * profile has answered, so a read that answered first was read a second time at once, every navigation (11 December
 * 2026: the three SEAP reads and the public money, twice each). A mount whose query no other page observes now takes
 * that answer as it is.
 *
 * Such a query can only be a prefetch, because a direct-purchase query no page shows is removed
 * (`removeDaQueriesWhenUnshown`). A query no page has shown yet is either that prefetch, at most its gcTime old
 * (30 s), or the server's seed (`dataUpdateCount` 0, never read again). Any other mount (another page observing the
 * same key, a later visit) reads again as before. The publication watch still drops every such answer when the
 * publication moves.
 *
 * The rule holds on its own, not on the loader: an answer older than a prefetch can live (DA_QUERY_CACHE's gcTime),
 * or one whose last read failed, is read again too. A query another page has just left, in the same commit, keeps its
 * data until its removal one tick later.
 *
 * TanStack Query adds the mounting observer before it asks (`onSubscribe`), so the page's own observer is counted.
 */
export function readsAgainOnMount(query: {
  readonly state: { readonly dataUpdateCount: number; readonly dataUpdatedAt: number; readonly status: string }
  getObserversCount(): number
}): boolean {
  if (query.state.dataUpdateCount === 0) return false
  return query.getObserversCount() > 1 || query.state.status === 'error' || Date.now() - query.state.dataUpdatedAt > DA_QUERY_CACHE.gcTime
}
