import { createFileRoute } from '@tanstack/react-router'
import { FILTERED_VIEW, isGroupViewFiltered, parliamentRecordHeaders, parliamentRecordRouteHead } from '@/features/parliament/seo/parliament-head'
import {
  parseGroupDetailSearch,
  type ParliamentGroupDetailSearch,
} from '@/features/parliament/lib/group-roster'

export const Route = createFileRoute('/parlament/grupuri/$groupId')({
  // The roster filters are shareable state, so they live in the URL. The parse
  // is tolerant: a hand-edited param never throws, it just drops the filter.
  validateSearch: (search: Record<string, unknown>): ParliamentGroupDetailSearch =>
    parseGroupDetailSearch(search),
  // The server reads the group in the term the address asks for and seeds it under the page's key, so the HTML names
  // it, with a canonical of its own (gsc-duplicates-20261207). Its roster as the latest term seats it is indexed; another
  // term or a roster filter is crawled, not indexed (owner, 7 Dec 2026). A failed read is a 503 shell no cache keeps.
  loaderDeps: ({ search }) => ({ legislatura: search.legislatura }),
  loader: async ({ context, params, deps }) => {
    const { loadGroupPage } = await import('@/features/parliament/seo/parliament-record-loader')
    return loadGroupPage(context.queryClient, params.groupId, deps.legislatura)
  },
  headers: ({ loaderData }) => parliamentRecordHeaders(loaderData),
  head: ({ loaderData, match }) =>
    parliamentRecordRouteHead({ load: loaderData, siteUrl: match.context.siteUrl, locale: match.context.locale, view: isGroupViewFiltered(parseGroupDetailSearch(match.search)) ? FILTERED_VIEW : null }),
})
