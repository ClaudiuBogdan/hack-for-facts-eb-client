import { createFileRoute } from '@tanstack/react-router'
import { ParliamentMembersListSearchSchema } from '@/schemas/parliament-search'
import { loadParliamentList, parliamentListHeaders } from '@/features/parliament/seo/parliament-list-loader'
import { getSiteUrl } from '@/config/env'
import { ParliamentListFramePending } from '@/features/parliament/components/parliament-list-frame'
import { buildParliamentListHead, isPageOne } from '@/features/parliament/seo/parliament-head'

/**
 * `/parlament/grupuri`: the list's own address (owner, 9 Dec 2026; it was `/parlament?tab=grupuri`, which answers 301
 * here). Its filters live in the address, read by its own schema: a value it cannot read is dropped, never thrown.
 */
export const Route = createFileRoute('/parlament/_lists/grupuri/')({
  validateSearch: ParliamentMembersListSearchSchema,
  pendingComponent: MembersListPending,
  // Page one, without a filter, is indexed under its own address; a filter, a page size or a later page is crawled,
  // not indexed (owner, 7 Dec 2026, gsc-duplicates-20261207).
  loaderDeps: ({ search }) => ({ firstPage: isPageOne(search, 'grupuri') }),
  loader: ({ context, deps }) => loadParliamentList('grupuri', context.queryClient, deps.firstPage),
  head: ({ match }) =>
    buildParliamentListHead({ page: 'grupuri', siteUrl: match.context.siteUrl ?? getSiteUrl(), locale: match.context.locale, search: match.search }),
  headers: ({ loaderData }) => parliamentListHeaders(loaderData?.complete),
})

function MembersListPending() {
  return <ParliamentListFramePending section="grupuri" />
}
