import { createFileRoute } from '@tanstack/react-router'
import { shareImageLang } from '@/lib/share-image-version'
import { BILL_TAB_VIEWS, leafRouteId, parliamentRecordHeaders, parliamentRecordRouteHead } from '@/features/parliament/seo/parliament-head'

/**
 * `/parlament/proiecte/$billId` — one bill, and its tabs (`documente`, `etape`, `voturi`).
 *
 * The server reads the bill before the render and seeds it under the page's key, so the HTML names it (title, H1,
 * text) and carries a canonical of its own: every bill had been served the same shell and Google folded distinct bills
 * into one (gsc-duplicates-20261207). A bill the API does not have is a 404; a failed read a 503 shell no cache keeps.
 * The base page is indexed; its tabs are crawled but not indexed (owner, 7 Dec 2026). Only this route sets headers.
 */
export const Route = createFileRoute('/parlament/proiecte/$billId')({
  loader: async ({ context, params }) => {
    const { loadBillPage } = await import('@/features/parliament/seo/parliament-record-loader')
    return loadBillPage(context.queryClient, params.billId)
  },
  headers: ({ loaderData }) => parliamentRecordHeaders(loaderData),
  head: ({ loaderData, matches, match }) =>
    parliamentRecordRouteHead({ load: loaderData, siteUrl: match.context.siteUrl, locale: match.context.locale, imageLang: shareImageLang(match.search), view: BILL_TAB_VIEWS[leafRouteId(matches) ?? ''] }),
})
