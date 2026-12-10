import { useQuery } from '@tanstack/react-query'
import { usePagingGate, type PagingGateState } from '@/components/auth/use-paging-gate'
import type { ParliamentVoteSummary, ParliamentVotesSearch } from '@/schemas/parliament'
import { listReadFailure } from '../lib/list-read-failure'
import { fetchVoteKindCounts } from '../api/graphql/votes-kind-counts'
import { PARLIAMENT_QUERY_KEY } from './parliament-hub-queries'
import { useParliamentVotesBrowse } from './use-parliament-data'

/** The votes list as the register shows it: its rows, the server's count, and the way to more. */
export type VotesRegisterList = {
  readonly votes: readonly ParliamentVoteSummary[]
  /** What the filter matches, as the server counts it; capped at 10,000 (`totalEstimated`). */
  readonly total: number | undefined
  readonly totalEstimated: boolean
  readonly isLoading: boolean
  /** The list itself failed (no rows to keep). A refused next page is no failure: the rows stay and the sign-in control stands where "more" was. */
  readonly failed: boolean
  /** A later page failed: the rows read stay, and the failure and its retry stand at the foot. */
  readonly laterPageFailed: boolean
  readonly hasMore: boolean
  readonly gate: PagingGateState
  readonly isLoadingMore: boolean
  readonly loadMore: () => void
  readonly retry: () => void
  /** Asks again for the later page that failed. */
  readonly retryLaterPage: () => void
}

/**
 * Today's read (`useParliamentVotesBrowse`, one page, then a page per ask for a signed-in reader), in the shape the
 * register needs. Browser-only, as before: the page's head and frame are the server's.
 */
export function useVotesRegisterList(search: ParliamentVotesSearch): VotesRegisterList {
  const query = useParliamentVotesBrowse(search)
  const votes = query.data?.pages.flatMap((page) => page.votes) ?? []
  const first = query.data?.pages[0]
  // An anonymous visitor reads the first page only (owner, 1 Dec 2026).
  const gate = usePagingGate({ hasMore: query.hasNextPage, error: query.error })
  const failure = listReadFailure({ isError: query.isError, error: query.error, isFetchNextPageError: query.isFetchNextPageError, isRefetching: query.isRefetching, rowCount: votes.length })
  return {
    votes,
    total: first?.total,
    totalEstimated: first?.totalEstimated === true,
    isLoading: query.isLoading,
    failed: failure === 'list',
    laterPageFailed: failure === 'later-page',
    hasMore: query.hasNextPage,
    gate,
    isLoadingMore: query.isFetchingNextPage,
    loadMore: () => {
      if (gate === 'open') void query.fetchNextPage()
    },
    retry: () => void query.refetch(),
    retryLaterPage: () => void query.fetchNextPage(),
  }
}

/**
 * The kinds' counts under the list's other filters, for the panel: read only while the panel is open (`enabled`), so
 * a visit that never opens it makes no count request.
 */
export function useVotesKindCounts(search: ParliamentVotesSearch, enabled: boolean) {
  const { tipVot: _kinds, page: _page, pageSize: _pageSize, ordine: _order, ...filters } = search
  return useQuery({
    queryKey: [...PARLIAMENT_QUERY_KEY, 'votes-kind-counts', filters],
    queryFn: () => fetchVoteKindCounts(filters),
    enabled,
    staleTime: 10 * 60 * 1000,
  })
}
