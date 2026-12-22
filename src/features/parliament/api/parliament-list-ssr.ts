import type { QueryClient } from '@tanstack/react-query'
import { votesBrowseKey } from '../hooks/parliament-hub-queries'
import { parliamentBillsListQuery, parliamentBillStatusCountsQuery } from '../hooks/use-bills-list'
import { billsReadSearch, readBillsQuestion } from '../lib/bills-list-question'
import { votesListRead } from '../lib/votes-register'
import { fetchParliamentVotes } from './parliament-api'
import { seedRead } from './parliament-hub-ssr'

const LIST_WAIT_MS = 2_000

/** Fixed anonymous reads only. Never pass a request's filters, cursor or later pages to the shared memo. */
export async function seedParliamentList(queryClient: QueryClient, page: 'proiecte' | 'voturi'): Promise<boolean> {
  if (page === 'voturi') {
    const search = votesListRead({})
    return seedRead(queryClient, {
      queryKey: votesBrowseKey(search),
      // The register consumes an infinite query. Hydrate only its first page.
      queryFn: async () => ({ pages: [await fetchParliamentVotes(search, undefined)], pageParams: [undefined] }),
    }, LIST_WAIT_MS)
  }
  const search = billsReadSearch(readBillsQuestion({}), 1)
  const results = await Promise.all([
    seedRead(queryClient, parliamentBillsListQuery(search), LIST_WAIT_MS),
    seedRead(queryClient, parliamentBillStatusCountsQuery(search), LIST_WAIT_MS),
  ])
  return results.every(Boolean)
}
