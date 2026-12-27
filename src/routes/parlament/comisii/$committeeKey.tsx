import { createFileRoute } from '@tanstack/react-router'
import { parliamentRecordHeaders, parliamentRecordRouteHead } from '@/features/parliament/seo/parliament-head'

/**
 * `/parlament/comisii/$committeeKey` — one committee. The server reads it before the render and seeds it under the
 * page's key, so the HTML names it, with a canonical of its own (gsc-duplicates-20261207). A committee the API does not
 * have is a 404; a failed read a 503 shell no cache keeps.
 */
export const Route = createFileRoute('/parlament/comisii/$committeeKey')({
  loader: async ({ context, params }) => {
    const { loadCommitteePage } = await import('@/features/parliament/seo/parliament-record-loader')
    return loadCommitteePage(context.queryClient, params.committeeKey)
  },
  headers: ({ loaderData }) => parliamentRecordHeaders(loaderData),
  head: ({ loaderData, match }) => parliamentRecordRouteHead({ load: loaderData, siteUrl: match.context.siteUrl, locale: match.context.locale }),
})
