import { createFileRoute, notFound } from '@tanstack/react-router'
import { shareImageLang } from '@/lib/share-image-version'
import { ParliamentVoteNotFoundPage } from '@/features/parliament/components/parliament-not-found-page'
import { FILTERED_VIEW, parliamentRecordHeaders, parliamentRecordRouteHead } from '@/features/parliament/seo/parliament-head'
import {
  parseVoteDetailSearch,
  type VoteDetailSearch,
} from '@/features/parliament/lib/vote-detail-search'

export const Route = createFileRoute('/parlament/voturi/$chamber/$voteId')({
  params: {
    parse: ({ chamber, voteId }) => {
      if (chamber !== 'camera' && chamber !== 'senat') throw notFound()
      return { chamber, voteId } as const
    },
  },
  notFoundComponent: ParliamentVoteRouteNotFound,
  // Which positions are on screen is shareable state, so it lives in the URL and
  // is validated on the server side of the render — the tab a link names is the
  // tab the first paint shows, with no client-side correction step.
  validateSearch: (search: Record<string, unknown>): VoteDetailSearch =>
    parseVoteDetailSearch(search),
  // The server reads the division before the render and seeds it under the page's key, so the HTML names it and
  // carries a canonical of its own (gsc-duplicates-20261207). A division the API does not have is a 404; a failed or
  // late read (the detail reads several ballot pages) a 503 shell no cache keeps. A chosen tab of positions is crawled
  // but not indexed (owner, 7 Dec 2026).
  loader: async ({ context, params }) => {
    const { loadVotePage } = await import('@/features/parliament/seo/parliament-record-loader')
    return loadVotePage(context.queryClient, params.chamber, params.voteId)
  },
  headers: ({ loaderData }) => parliamentRecordHeaders(loaderData),
  head: ({ loaderData, match }) =>
    parliamentRecordRouteHead({ load: loaderData, siteUrl: match.context.siteUrl, locale: match.context.locale, imageLang: shareImageLang(match.search), view: match.search.alegere ? FILTERED_VIEW : null }),
})

function ParliamentVoteRouteNotFound() {
  const { chamber, voteId } = Route.useParams()
  return <ParliamentVoteNotFoundPage chamber={chamber} voteId={voteId} />
}
