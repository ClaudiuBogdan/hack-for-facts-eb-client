import { createFileRoute, redirect } from '@tanstack/react-router'
import { createNoStoreHeaders, createPublicPageCacheHeaders } from '@/lib/http-cache'
import { shouldBlockLoaderForSsr } from '@/lib/ssr/loader-blocking'
import { readRequestOrigin } from '@/lib/ssr/page-response'
import { getSiteUrl } from '@/config/env'
import { buildParliamentListHead } from '@/features/parliament/seo/parliament-head'
import { parliamentLegacyTabTarget } from '@/features/parliament/lib/parliament-list-address'

export interface ParliamentLoaderData {
  /** False when one of the hub's server reads failed: that render is served once, not cached. */
  readonly complete: boolean
  /** The request's origin, for the head's canonical (the same on the server and in the browser). */
  readonly siteUrl?: string
  /**
   * The first day of the figures' twelve months (`YYYY-MM-DD`, Bucharest), computed once here so the server's reads
   * and the browser's hydration ask under one key. The page reads it from here, never from a clock.
   */
  readonly windowStart: string
}

/**
 * `/parlament` — the main page: its head with the six lists, its figures, then its own bands.
 *
 * The lists left this address for their own (`/parlament/voturi`, `/parlament/proiecte`, `/parlament/grupuri`,
 * owner, 9 Dec 2026): an old `?tab=` address answers 301 in one hop (`parliament-list-address.ts`). The route has no
 * search schema on purpose: the router validates an address with every matched route's schema before any
 * `beforeLoad` and redirects when the result differs, so a schema here would answer a first redirect for a value it
 * drops, and the 301 would be a second hop.
 *
 * The main page's first screen is read on the server, under the keys its hooks use, so the HTML carries the votes,
 * bills, agenda and groups and the browser makes none of those reads after hydration (`parliament-hub-ssr.ts`). In
 * the browser the loader starts the same reads and returns at once.
 */
export const Route = createFileRoute('/parlament/')({
  ssr: true,
  beforeLoad: ({ search }) => {
    const target = parliamentLegacyTabTarget(search as Record<string, unknown>)
    if (target) throw redirect({ to: target.to, search: target.search as never, replace: true, statusCode: 301 })
  },
  loader: async ({ context }): Promise<ParliamentLoaderData> => {
    const siteUrl = await Promise.resolve()
      .then(() => readRequestOrigin())
      .catch(() => undefined)
    const origin = siteUrl ? { siteUrl } : {}
    const hub = await import('@/features/parliament/api/parliament-hub-ssr')
    const windowStart = hub.parliamentWindowStart(new Date())
    if (!shouldBlockLoaderForSsr()) {
      hub.prefetchParliamentHub(context.queryClient, windowStart)
      return { complete: true, windowStart, ...origin }
    }
    return { ...(await hub.seedParliamentHubForSsr(context.queryClient, windowStart)), windowStart, ...origin }
  },
  // Indexed under its own address; a filter or a later page is crawled, not indexed (owner, 7 Dec 2026,
  // gsc-duplicates-20261207). A render with a failed read keeps the page's own title and words but names no
  // canonical: it is served once, uncached (below), and says `noindex` until a whole render replaces it.
  head: ({ loaderData, match }) =>
    buildParliamentListHead({
      page: 'hub',
      siteUrl: loaderData?.siteUrl ?? getSiteUrl(),
      locale: match.context.locale,
      search: match.search,
      degraded: loaderData?.complete === false,
    }),
  // A render with a failed read is not worth caching for everyone: it is
  // served once and the next request reads again.
  headers: ({ loaderData }) =>
    loaderData?.complete !== true
      ? // The layout's cache headers merge key by key: a CDN directive of its own would outlive this one.
        { ...createNoStoreHeaders(), 'CDN-Cache-Control': 'no-store' }
      : createPublicPageCacheHeaders({
          canonicalHtml: true,
          sharedMaxAgeSeconds: 600,
          staleWhileRevalidateSeconds: 3600,
        }),
})
