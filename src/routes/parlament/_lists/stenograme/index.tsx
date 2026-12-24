import { createFileRoute } from '@tanstack/react-router'
import { ParliamentSpeechesSearchSchema } from '@/schemas/parliament-search'
import { createPublicPageCacheHeaders } from '@/lib/http-cache'
import { getSiteUrl } from '@/config/env'
import { ParliamentListFramePending } from '@/features/parliament/components/parliament-list-frame'
import { buildParliamentListHead } from '@/features/parliament/seo/parliament-head'

export const Route = createFileRoute('/parlament/_lists/stenograme/')({
  pendingComponent: StenogramsListPending,
  validateSearch: ParliamentSpeechesSearchSchema,
  // Page one, without a filter, is indexed under its own address; a filter, a page size or a later page is crawled, not
  // indexed (owner, 7 Dec 2026, gsc-duplicates-20261207).
  head: ({ match }) =>
    buildParliamentListHead({ page: 'stenograme', siteUrl: match.context.siteUrl ?? getSiteUrl(), locale: match.context.locale, search: match.search }),
  headers: () =>
    createPublicPageCacheHeaders({
      sharedMaxAgeSeconds: 600,
      staleWhileRevalidateSeconds: 3600,
    }),
})

function StenogramsListPending() {
  return <ParliamentListFramePending section="stenograme" />
}
