import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useHoldLaterPage, usePagingGate } from '@/components/auth/use-paging-gate'
import { AUTH_SCOPED_META } from '@/lib/auth/auth-scope'
import { fetchParliamentConstituencies, fetchParliamentMembersList, fetchParliamentSeats } from '../api/parliament-members-list-api'
import { toAddressPatch, type MembersListPatch, type MembersListQuery } from '../lib/members-list-state'
import { useListSearchUpdate } from './use-list-search-update'
import { PARLIAMENT_QUERY_KEY } from './parliament-hub-queries'

/** Every current seat, both chambers: one read for the two hemicycles (and the seats without a constituency). */
export function useParliamentSeats() {
  return useQuery({ queryKey: [...PARLIAMENT_QUERY_KEY, 'members-list', 'seats'], queryFn: fetchParliamentSeats, staleTime: 10 * 60 * 1000 })
}

/** The constituencies of both chambers, for the county control. */
export function useParliamentConstituencies() {
  return useQuery({ queryKey: [...PARLIAMENT_QUERY_KEY, 'members-list', 'constituencies'], queryFn: fetchParliamentConstituencies, staleTime: 10 * 60 * 1000 })
}

/**
 * A page of the list, with today's hold: a reader who is not signed in reads the first page whatever the address asks
 * (owner, 1 Dec 2026), and a later page is a signed-in read (its answer is dropped when the reader changes).
 *
 * The rows on screen stay while the next answer is on its way, so the list does not collapse under the controls; they
 * are another filter's rows, so `stale` dims them. A failed read shows none of them.
 */
export function useParliamentMembersDirectory(query: MembersListQuery) {
  const hold = useHoldLaterPage(query.page > 1)
  const asked = hold ? { ...query, page: 1 } : query
  const result = useQuery({
    queryKey: [...PARLIAMENT_QUERY_KEY, 'members-list', 'page', asked],
    queryFn: () => fetchParliamentMembersList(asked),
    meta: asked.page > 1 ? AUTH_SCOPED_META : undefined,
  })
  const gate = usePagingGate({ hasMore: result.data !== undefined && result.data.page < result.data.totalPages, error: result.error })
  const [kept, setKept] = useState(result.data)
  if (result.data && result.data !== kept) setKept(result.data)
  const shown = result.data ?? (result.isError ? undefined : kept)
  return { ...result, shown, stale: shown !== undefined && shown !== result.data, gate }
}

export type MembersDirectory = ReturnType<typeof useParliamentMembersDirectory>

/** The list's controls that are not links: the address after a patch (replace, keep the scroll and the language). */
export function useMembersListUpdate(): (patch: MembersListPatch) => void {
  const update = useListSearchUpdate()
  return (patch) => update(toAddressPatch(patch))
}
