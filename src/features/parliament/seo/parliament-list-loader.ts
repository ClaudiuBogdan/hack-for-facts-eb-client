import type { QueryClient } from '@tanstack/react-query'
import { createNoStoreHeaders, createPublicPageCacheHeaders } from '@/lib/http-cache'
import { shouldBlockLoaderForSsr } from '@/lib/ssr/loader-blocking'

export async function loadParliamentList(page: 'proiecte' | 'voturi', queryClient: QueryClient, firstPage: boolean) {
  if (!firstPage || !shouldBlockLoaderForSsr()) return { complete: true }
  const { seedParliamentList } = await import('../api/parliament-list-ssr')
  return { complete: await seedParliamentList(queryClient, page) }
}

export function parliamentListHeaders(complete: boolean | undefined) {
  return complete === true
    ? createPublicPageCacheHeaders({ sharedMaxAgeSeconds: 600, staleWhileRevalidateSeconds: 3600 })
    : { ...createNoStoreHeaders(), 'CDN-Cache-Control': 'no-store' }
}
