import type { QueryClient } from '@tanstack/react-query'
import { createNoStoreHeaders, createPublicPageCacheHeaders } from '@/lib/http-cache'
import { shouldBlockLoaderForSsr } from '@/lib/ssr/loader-blocking'
import { readRequestOrigin } from '@/lib/ssr/page-response'

export async function loadParliamentList(page: 'proiecte' | 'voturi', queryClient: QueryClient, firstPage: boolean) {
  const siteUrl = await Promise.resolve().then(() => readRequestOrigin()).catch(() => undefined)
  if (!firstPage || !shouldBlockLoaderForSsr()) return { siteUrl, complete: true }
  const { seedParliamentList } = await import('../api/parliament-list-ssr')
  return { siteUrl, complete: await seedParliamentList(queryClient, page) }
}

export function parliamentListHeaders(complete: boolean | undefined) {
  return complete === true
    ? createPublicPageCacheHeaders({ sharedMaxAgeSeconds: 600, staleWhileRevalidateSeconds: 3600 })
    : { ...createNoStoreHeaders(), 'CDN-Cache-Control': 'no-store' }
}
