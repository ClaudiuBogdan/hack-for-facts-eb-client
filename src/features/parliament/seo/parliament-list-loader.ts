import type { QueryClient } from '@tanstack/react-query'
import { createNoStoreHeaders, createPublicPageCacheHeaders } from '@/lib/http-cache'
import { shouldBlockLoaderForSsr } from '@/lib/ssr/loader-blocking'
import { readRequestOrigin } from '@/lib/ssr/page-response'
import type { ParliamentListSectionId } from '../lib/parliament-sections'
import { transcriptDueDay } from '../lib/transcript-gap'

/** A list's first page, read on the server within a short wait. One that is late leaves the page as it was: 200, stored by no cache. */
export async function loadParliamentList(page: ParliamentListSectionId, queryClient: QueryClient, firstPage: boolean, now = new Date()) {
  const siteUrl = await Promise.resolve().then(() => readRequestOrigin()).catch(() => undefined)
  if (!firstPage || !shouldBlockLoaderForSsr()) return { siteUrl, complete: true }
  const { seedParliamentList } = await import('../api/parliament-list-ssr')
  return { siteUrl, complete: await seedParliamentList(queryClient, page, now) }
}

/**
 * The transcripts list, with the day its note about a chamber's missing transcripts is asked by. The day goes with the
 * page: a shared cache may hand it out after midnight, and the browser has to ask under the key the server filled.
 */
export async function loadTranscriptsList(queryClient: QueryClient, firstPage: boolean) {
  const now = new Date()
  return { ...(await loadParliamentList('stenograme', queryClient, firstPage, now)), transcriptsDue: transcriptDueDay(now) }
}

export function parliamentListHeaders(complete: boolean | undefined) {
  return complete === true
    ? createPublicPageCacheHeaders({ sharedMaxAgeSeconds: 600, staleWhileRevalidateSeconds: 3600 })
    : { ...createNoStoreHeaders(), 'CDN-Cache-Control': 'no-store' }
}
