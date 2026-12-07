import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { FILTERED_VIEW, parliamentRecordHeaders, parliamentRecordRouteHead } from '@/features/parliament/seo/parliament-head'
import {
  parseVoteDetailSearch,
  type VoteDetailSearch,
} from '@/features/parliament/lib/vote-detail-search'

const VoteDetailParamsSchema = z.object({
  chamber: z.enum(['camera', 'senat']),
  voteId: z.string(),
})

export const Route = createFileRoute('/parlament/voturi/$chamber/$voteId')({
  params: {
    parse: (params) => VoteDetailParamsSchema.parse(params),
  },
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
    parliamentRecordRouteHead({ load: loaderData, locale: match.context.locale, view: match.search.alegere ? FILTERED_VIEW : null }),
})
