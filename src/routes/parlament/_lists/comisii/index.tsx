import { createFileRoute } from '@tanstack/react-router'
import { createPublicPageCacheHeaders } from '@/lib/http-cache'
import { readRequestOrigin } from '@/lib/ssr/page-response'
import { getSiteUrl } from '@/config/env'
import { ParliamentListFramePending } from '@/features/parliament/components/parliament-list-frame'
import { buildParliamentListHead } from '@/features/parliament/seo/parliament-head'
import { parseCommitteesListSearch, type CommitteesListSearch } from '@/features/parliament/lib/committees-list-search'

/**
 * Committee browse filters live in the URL (AGENTS.md: URL search params are the
 * app's shareable-state contract): `chamber`, `legislatura`, `tip`, `q`. A value the
 * list cannot read comes back as `undefined`, so the root's raw copy of it does not
 * survive (`committees-list-search.ts`).
 */
export const Route = createFileRoute('/parlament/_lists/comisii/')({
  pendingComponent: CommitteesListPending,
  validateSearch: (search: Record<string, unknown>): CommitteesListSearch => parseCommitteesListSearch(search),
  // Page one, without a filter, is indexed under its own address; a filter, a page size or a later page is crawled, not
  // indexed (owner, 7 Dec 2026, gsc-duplicates-20261207).
  loader: async () => ({ siteUrl: await Promise.resolve().then(() => readRequestOrigin()).catch(() => undefined) }),
  head: ({ loaderData, match }) =>
    buildParliamentListHead({ page: 'comisii', siteUrl: loaderData?.siteUrl ?? getSiteUrl(), locale: match.context.locale, search: match.search }),
  headers: () =>
    createPublicPageCacheHeaders({
      sharedMaxAgeSeconds: 600,
      staleWhileRevalidateSeconds: 3600,
    }),
})

function CommitteesListPending() {
  return <ParliamentListFramePending section="comisii" />
}
