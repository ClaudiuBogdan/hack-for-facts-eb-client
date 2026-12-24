import { createFileRoute } from '@tanstack/react-router'
import { ParliamentStenogramReaderSearchSchema } from '@/schemas/parliament-search'
import { FILTERED_VIEW, parliamentRecordHeaders, parliamentRecordRouteHead } from '@/features/parliament/seo/parliament-head'

/**
 * One sitting, read as a document. Flat route file (`sedinte.$sessionKey`) so
 * `sedinte` never becomes a bare route of its own — `/parlament/stenograme` is
 * already the list, and a second empty index for it would be a dead end.
 *
 * The server reads the whole sitting before the render and seeds it under the reader's key, so the HTML carries the
 * debate itself and names the sitting, with a canonical of its own (gsc-duplicates-20261207). The focus on one
 * contribution (`?interventie=`) is the same document: it keeps the sitting's canonical and stays indexed. A filter by
 * speakers (`?vorbitori=`) is another view: crawled, not indexed. A sitting the API does not know is a 404; one kept
 * as source only is served unindexed; a failed read is a 503 shell no cache keeps. A canonical transcript changes
 * only when its capture is re-parsed, so it caches like the other public parliament pages.
 */
export const Route = createFileRoute('/parlament/stenograme/sedinte/$sessionKey')({
  validateSearch: ParliamentStenogramReaderSearchSchema,
  loader: async ({ context, params }) => {
    const { loadSittingPage } = await import('@/features/parliament/seo/parliament-record-loader')
    return loadSittingPage(context.queryClient, params.sessionKey)
  },
  headers: ({ loaderData }) => parliamentRecordHeaders(loaderData),
  head: ({ loaderData, match }) =>
    parliamentRecordRouteHead({ load: loaderData, siteUrl: match.context.siteUrl, locale: match.context.locale, view: match.search.vorbitori?.length ? FILTERED_VIEW : null }),
})
