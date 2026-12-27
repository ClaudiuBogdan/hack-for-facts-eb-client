import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { AUTH_SCOPED_META } from '@/lib/auth/auth-scope'
import type { ParliamentBillsSearch } from '@/schemas/parliament'
import { fetchParliamentBillsList, fetchParliamentBillStatusCounts } from '../api/parliament-bills-list-api'
import { PARLIAMENT_QUERY_KEY } from './parliament-hub-queries'

/**
 * The bills list's two reads (`/parlament/proiecte`). Both keep the last answer on screen while the next one is read
 * (`keepPreviousData`), so a filter does not empty the page and move it.
 */

export function parliamentBillsListQuery(search: ParliamentBillsSearch) {
  return {
    queryKey: [...PARLIAMENT_QUERY_KEY, 'bills-list', search] as const,
    queryFn: () => fetchParliamentBillsList(search),
  }
}

/** The counts ignore the stage, the order and the page: one answer serves every tile and every page of a filter. */
export function billStatusCountsFilter(search: ParliamentBillsSearch): ParliamentBillsSearch {
  const { billLocation: _stage, sortBy: _sort, page: _page, pageSize: _pageSize, ...filter } = search
  return filter
}

export function parliamentBillStatusCountsQuery(search: ParliamentBillsSearch) {
  const filter = billStatusCountsFilter(search)
  return {
    queryKey: [...PARLIAMENT_QUERY_KEY, 'bill-status-counts', filter] as const,
    queryFn: () => fetchParliamentBillStatusCounts(filter),
  }
}

export function useBillsList(search: ParliamentBillsSearch) {
  return useQuery({
    ...parliamentBillsListQuery(search),
    placeholderData: keepPreviousData,
    // A later page is read for a signed-in reader only: its answer is dropped when the identity changes.
    meta: (search.page ?? 1) > 1 ? AUTH_SCOPED_META : undefined,
  })
}

export function useBillStatusCounts(search: ParliamentBillsSearch) {
  return useQuery({ ...parliamentBillStatusCountsQuery(search), placeholderData: keepPreviousData })
}
