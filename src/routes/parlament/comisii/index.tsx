import { createFileRoute } from '@tanstack/react-router'
import { createPublicPageCacheHeaders } from '@/lib/http-cache'
import { readRequestOrigin } from '@/lib/ssr/page-response'
import { getSiteUrl } from '@/config/env'
import { buildParliamentListHead } from '@/features/parliament/seo/parliament-head'
import {
  parseCommitteeBrowseSearch,
  type ParliamentCommitteeBrowseSearch,
} from '@/features/parliament/lib/committee-browse-search'

/**
 * Committee browse filters live in the URL (AGENTS.md: URL search params are the
 * app's shareable-state contract). They used to be component `useState`, so a
 * filtered committee list could not be linked, bookmarked, or restored on
 * back-navigation.
 */
export const Route = createFileRoute('/parlament/comisii/')({
  validateSearch: (search: Record<string, unknown>): ParliamentCommitteeBrowseSearch =>
    parseCommitteeBrowseSearch(search),
  // Page one, without a filter, is indexed under its own address; a filter or a later page is crawled, not indexed
  // (owner, 7 Dec 2026, gsc-duplicates-20261207).
  loader: async () => ({ siteUrl: await Promise.resolve().then(() => readRequestOrigin()).catch(() => undefined) }),
  head: ({ loaderData, match }) =>
    buildParliamentListHead({ page: 'comisii', siteUrl: loaderData?.siteUrl ?? getSiteUrl(), locale: match.context.locale, search: match.search }),
  headers: () =>
    createPublicPageCacheHeaders({
      sharedMaxAgeSeconds: 600,
      staleWhileRevalidateSeconds: 3600,
    }),
})
