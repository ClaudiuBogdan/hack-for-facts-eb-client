import { createFileRoute } from '@tanstack/react-router'
import { parliamentRecordHeaders, parliamentRecordRouteHead } from '@/features/parliament/seo/parliament-head'

/**
 * `/parlament/agenda/$agendaKey` — one chamber's approved agenda. The server reads it before the render and seeds it
 * under the page's key, so the HTML names it, with a canonical of its own (gsc-duplicates-20261207). An agenda the API
 * does not have is a 404; a failed read a 503 shell no cache keeps.
 */
export const Route = createFileRoute('/parlament/agenda/$agendaKey')({
  loader: async ({ context, params }) => {
    const { loadAgendaPage } = await import('@/features/parliament/seo/parliament-record-loader')
    return loadAgendaPage(context.queryClient, params.agendaKey)
  },
  headers: ({ loaderData }) => parliamentRecordHeaders(loaderData),
  head: ({ loaderData, match }) => parliamentRecordRouteHead({ load: loaderData, siteUrl: match.context.siteUrl, locale: match.context.locale }),
})
