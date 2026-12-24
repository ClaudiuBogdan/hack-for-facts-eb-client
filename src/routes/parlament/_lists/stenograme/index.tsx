import { createFileRoute } from '@tanstack/react-router'
import { ParliamentSpeechesSearchSchema } from '@/schemas/parliament-search'
import { loadParliamentList, parliamentListHeaders } from '@/features/parliament/seo/parliament-list-loader'
import { getSiteUrl } from '@/config/env'
import { ParliamentListFramePending } from '@/features/parliament/components/parliament-list-frame'
import { buildParliamentListHead, isPageOne } from '@/features/parliament/seo/parliament-head'

export const Route = createFileRoute('/parlament/_lists/stenograme/')({
  pendingComponent: StenogramsListPending,
  validateSearch: ParliamentSpeechesSearchSchema,
  // Page one, without a filter, is indexed under its own address; a filter, a page size or a later page is crawled, not
  // indexed (owner, 7 Dec 2026, gsc-duplicates-20261207).
  loaderDeps: ({ search }) => ({ firstPage: isPageOne(search) }),
  loader: ({ context, deps }) => loadParliamentList('stenograme', context.queryClient, deps.firstPage),
  head: ({ loaderData, match }) =>
    buildParliamentListHead({ page: 'stenograme', siteUrl: loaderData?.siteUrl ?? getSiteUrl(), locale: match.context.locale, search: match.search }),
  headers: ({ loaderData }) => parliamentListHeaders(loaderData?.complete),
})

function StenogramsListPending() {
  return <ParliamentListFramePending section="stenograme" />
}
