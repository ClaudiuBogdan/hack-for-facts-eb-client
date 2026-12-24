import type { QueryClient } from '@tanstack/react-query'
import { createNoStoreHeaders, createPublicPageCacheHeaders } from '@/lib/http-cache'
import { shouldBlockLoaderForSsr } from '@/lib/ssr/loader-blocking'
import type { ParliamentListSectionId } from '../lib/parliament-sections'
import { transcriptDueDay } from '../lib/transcript-gap'

/** A list's first page, read on the server within a short wait. One that is late leaves the page as it was: 200, stored by no cache. */
export async function loadParliamentList(page: ParliamentListSectionId, queryClient: QueryClient, firstPage: boolean, now = new Date()) {
  if (!firstPage || !shouldBlockLoaderForSsr()) return { complete: true }
  const { seedParliamentList } = await import('../api/parliament-list-ssr')
  return { complete: await seedParliamentList(queryClient, page, now) }
}

/**
 * The transcripts list, with the day its note about a chamber's missing transcripts is asked by. The day goes with the
 * page: a shared cache may hand it out after midnight, and the browser has to ask under the key the server filled.
 */
export async function loadTranscriptsList(queryClient: QueryClient, firstPage: boolean) {
  const now = new Date()
  return { ...(await loadParliamentList('stenograme', queryClient, firstPage, now)), transcriptsDue: transcriptDueDay(now) }
}

/**
 * The bills or the votes for their address: a search or a filter too, so that its rows are in the HTML. The address is
 * not a dependency of the route: in the browser the page's own queries follow it, and the loader has nothing to do again.
 */
export async function loadSearchableList(page: 'proiecte' | 'voturi', queryClient: QueryClient, firstPage: boolean, search: object) {
  if (firstPage || !shouldBlockLoaderForSsr()) return loadParliamentList(page, queryClient, firstPage)
  const { seedSearchedBills, seedSearchedVotes } = await import('../api/parliament-list-ssr')
  return { complete: await (page === 'proiecte' ? seedSearchedBills : seedSearchedVotes)(queryClient, search) }
}

export function parliamentListHeaders(complete: boolean | undefined) {
  return complete === true
    ? createPublicPageCacheHeaders({ sharedMaxAgeSeconds: 600, staleWhileRevalidateSeconds: 3600 })
    : { ...createNoStoreHeaders(), 'CDN-Cache-Control': 'no-store' }
}
