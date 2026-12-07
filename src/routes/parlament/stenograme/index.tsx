import { createFileRoute } from '@tanstack/react-router'
import { ParliamentSpeechesSearchSchema } from '@/schemas/parliament-search'
import { createPublicPageCacheHeaders } from '@/lib/http-cache'
import { readRequestOrigin } from '@/lib/ssr/page-response'
import { getSiteUrl } from '@/config/env'
import { buildParliamentListHead } from '@/features/parliament/seo/parliament-head'

export const Route = createFileRoute('/parlament/stenograme/')({
  validateSearch: ParliamentSpeechesSearchSchema,
  // Page one, without a filter, is indexed under its own address; a filter or a later page is crawled, not indexed
  // (owner, 7 Dec 2026, gsc-duplicates-20261207).
  loader: async () => ({ siteUrl: await Promise.resolve().then(() => readRequestOrigin()).catch(() => undefined) }),
  head: ({ loaderData, match }) =>
    buildParliamentListHead({ page: 'stenograme', siteUrl: loaderData?.siteUrl ?? getSiteUrl(), locale: match.context.locale, search: match.search }),
  headers: () =>
    createPublicPageCacheHeaders({
      sharedMaxAgeSeconds: 600,
      staleWhileRevalidateSeconds: 3600,
    }),
})
