import { createFileRoute } from '@tanstack/react-router'
import { loadParliamentList, parliamentListHeaders } from '@/features/parliament/seo/parliament-list-loader'
import { getSiteUrl } from '@/config/env'
import { ParliamentListFramePending } from '@/features/parliament/components/parliament-list-frame'
import { buildParliamentListHead, isPageOne } from '@/features/parliament/seo/parliament-head'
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
  loaderDeps: ({ search }) => ({ firstPage: isPageOne(search as Record<string, unknown>, 'comisii') }),
  loader: ({ context, deps }) => loadParliamentList('comisii', context.queryClient, deps.firstPage),
  head: ({ match }) =>
    buildParliamentListHead({ page: 'comisii', siteUrl: match.context.siteUrl ?? getSiteUrl(), locale: match.context.locale, search: match.search }),
  headers: ({ loaderData }) => parliamentListHeaders(loaderData?.complete),
})

function CommitteesListPending() {
  return <ParliamentListFramePending section="comisii" />
}
