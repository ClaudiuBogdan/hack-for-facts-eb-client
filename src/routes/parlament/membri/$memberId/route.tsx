import { createFileRoute } from '@tanstack/react-router'
import { leafRouteId, MEMBER_TAB_VIEWS, parliamentRecordHeaders, parliamentRecordRouteHead } from '@/features/parliament/seo/parliament-head'

/**
 * `/parlament/membri/$memberId` — one member's mandate, and its tabs.
 *
 * The server reads the member before the render and seeds it under the page's key, so the HTML names them and carries
 * a canonical of its own (gsc-duplicates-20261207). A member the API does not have is a 404; a failed read a 503 shell
 * no cache keeps. The profile is indexed; its tabs are crawled but not indexed (owner, 7 Dec 2026). Only this route
 * sets headers.
 */
export const Route = createFileRoute('/parlament/membri/$memberId')({
  loader: async ({ context, params }) => {
    const { loadMemberPage } = await import('@/features/parliament/seo/parliament-record-loader')
    return loadMemberPage(context.queryClient, params.memberId)
  },
  headers: ({ loaderData }) => parliamentRecordHeaders(loaderData),
  head: ({ loaderData, matches, match }) =>
    parliamentRecordRouteHead({ load: loaderData, siteUrl: match.context.siteUrl, locale: match.context.locale, view: MEMBER_TAB_VIEWS[leafRouteId(matches) ?? ''] }),
})
