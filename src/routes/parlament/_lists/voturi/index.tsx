import { createFileRoute } from '@tanstack/react-router'
import { ParliamentVotesListSearchSchema } from '@/schemas/parliament-search'
import { loadSearchableList, parliamentListHeaders } from '@/features/parliament/seo/parliament-list-loader'
import { getSiteUrl } from '@/config/env'
import { ParliamentListFramePending } from '@/features/parliament/components/parliament-list-frame'
import { buildParliamentListHead, isPageOne } from '@/features/parliament/seo/parliament-head'

/**
 * `/parlament/voturi`: the list's own address (owner, 9 Dec 2026; it was `/parlament?tab=voturi`, which answers 301
 * here). Its filters live in the address, read by its own schema: a value it cannot read is dropped, never thrown.
 */
export const Route = createFileRoute('/parlament/_lists/voturi/')({
  validateSearch: ParliamentVotesListSearchSchema,
  pendingComponent: VotesListPending,
  // Page one, without a filter, is indexed under its own address; a filter, a page size or a later page is crawled,
  // not indexed (owner, 7 Dec 2026, gsc-duplicates-20261207).
  loaderDeps: ({ search }) => ({ firstPage: isPageOne(search, 'voturi') }),
  loader: ({ context, deps, location }) => loadSearchableList('voturi', context.queryClient, deps.firstPage, location.search),
  head: ({ match }) =>
    buildParliamentListHead({ page: 'voturi', siteUrl: match.context.siteUrl ?? getSiteUrl(), locale: match.context.locale, search: match.search }),
  headers: ({ loaderData }) => parliamentListHeaders(loaderData?.complete),
})

function VotesListPending() {
  return <ParliamentListFramePending section="voturi" />
}
