import { createFileRoute } from '@tanstack/react-router'
import { loadParliamentList, parliamentListHeaders } from '@/features/parliament/seo/parliament-list-loader'
import { getSiteUrl } from '@/config/env'
import { ParliamentListFramePending } from '@/features/parliament/components/parliament-list-frame'
import { buildParliamentListHead, isPageOne } from '@/features/parliament/seo/parliament-head'
import {
  parseAgendaSearch,
  type ParliamentAgendaSearch,
} from '@/features/parliament/lib/agenda-format'

/**
 * The page, the year and the search term live in the URL, per the app's
 * shareable-state contract — a reader who links "orders of business from 2019"
 * must land on 2019, not on page 1 of everything.
 *
 * The parse is tolerant: a hand-edited param drops that one filter rather than
 * throwing the page away.
 */
export const Route = createFileRoute('/parlament/_lists/agenda/')({
  pendingComponent: AgendaListPending,
  validateSearch: (search: Record<string, unknown>): ParliamentAgendaSearch =>
    parseAgendaSearch(search),
  // Page one, without a filter, is indexed under its own address; a filter, a page size or a later page is crawled, not
  // indexed (owner, 7 Dec 2026, gsc-duplicates-20261207).
  loaderDeps: ({ search }) => ({ firstPage: isPageOne(search as Record<string, unknown>) }),
  loader: ({ context, deps }) => loadParliamentList('agenda', context.queryClient, deps.firstPage),
  head: ({ loaderData, match }) =>
    buildParliamentListHead({ page: 'agenda', siteUrl: loaderData?.siteUrl ?? getSiteUrl(), locale: match.context.locale, search: match.search }),
  headers: ({ loaderData }) => parliamentListHeaders(loaderData?.complete),
})

function AgendaListPending() {
  return <ParliamentListFramePending section="agenda" />
}
