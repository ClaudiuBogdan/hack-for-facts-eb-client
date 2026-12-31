import { createFileRoute, redirect } from '@tanstack/react-router'
import { msg } from '@lingui/core/macro'
import { getSiteUrl } from '@/config/env'
import { translatorFor } from '@/lib/i18n'
import { buildRouteHead } from '@/lib/page-head'
import { readUserCurrencyPreference, readUserInflationAdjustedPreference } from '@/lib/user-preferences'
import { shouldBlockLoaderForSsr } from '@/lib/ssr/loader-blocking'
// Small, and its auth modules are the app shell's already: no chunk of its own on the loader's path.
import { canReadLaterPagesNow } from '@/components/auth/use-paging-gate'

export type { EntityAnalyticsUrlState } from '@/lib/entity-analytics-query'

export const Route = createFileRoute('/entity-analytics')({
  // Rendered from the reader's cookies (currency, inflation, language), so kept by no browser or CDN (CACHE-001).
  headers: () => ({ 'Cache-Control': 'private, no-store', 'CDN-Cache-Control': 'no-store' }),
  beforeLoad: async ({ context, search, location, abortController }) => {
    const { queryClient } = context
    // Imported here, not at the top: the URL schema is built on the chart
    // schemas, which the route tree must not carry (docs/route-contracts.md).
    const { entityAnalyticsAddressWithoutUnread, entityAnalyticsQueryOptions, readEntityAnalyticsAddress, resolveEntityAnalyticsFilter } = await import('@/lib/entity-analytics-query')
    // A value the page cannot read leaves the address, once, before any read: the figures shown are the address's.
    const readable = entityAnalyticsAddressWithoutUnread(search)
    // Unless the reader went elsewhere while it downloaded: that navigation is over, and neither redirects nor reads.
    if (readable && !abortController.signal.aborted) throw redirect({ to: '/entity-analytics', search: readable as never, hash: location.hash, replace: true })
    const parsed = readEntityAnalyticsAddress(search)
    const [currency, inflationAdjusted] = await Promise.all([
      readUserCurrencyPreference(), readUserInflationAdjustedPreference(),
    ])
    const entityAnalyticsPreferences = { currency, inflationAdjusted }
    if (parsed.view === 'table' && !abortController.signal.aborted) {
      const rows = queryClient.prefetchQuery(entityAnalyticsQueryOptions({
        ...parsed,
        // A later page is a signed-in visitor's (owner, 1 December 2026): the server, and a browser that does
        // not know the visitor signed in, read the first page, as the page does; the address keeps the page asked.
        page: canReadLaterPagesNow() ? parsed.page : 1,
        filter: resolveEntityAnalyticsFilter(parsed.filter, entityAnalyticsPreferences),
      }))
      // The server sends the table's rows in the HTML, not a skeleton that
      // only hydration fills: the response waited for the query anyway (the
      // route cache keeps the whole body). A client navigation shows the page
      // at once and the rows when they come.
      if (shouldBlockLoaderForSsr()) await rows
    }
    return { entityAnalyticsPreferences }
  },
  // In the request's own language: the shared Lingui instance may hold another request's.
  head: ({ match }) => {
    const translator = translatorFor(match.context.locale, match.pathname)
    return buildRouteHead({
      siteUrl: match.context.siteUrl ?? getSiteUrl(),
      title: translator._(msg`Entity analytics – Transparenta.eu`),
      description: translator._(msg`Analyze aggregated values per entity and explore top entities by amount and per capita.`),
      // The page stays for its links and its full filter panel; /public-institutions is the one to index (owner, 25 November 2026).
      path: '/public-institutions',
      locale: match.context.locale,
      indexable: true,
      languageAlternates: false,
    })
  },
})
