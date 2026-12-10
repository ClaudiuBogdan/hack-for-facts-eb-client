import { useQuery } from '@tanstack/react-query'
import { useHoldLaterPage, usePagingGate, type PagingGateState } from '@/components/auth/use-paging-gate'
import { isAuthRequired } from '@/lib/api/auth-required'
import type { ParliamentAgenda } from '@/schemas/parliament'
import { AGENDAS_PAGE_SIZE, type ParliamentAgendaFilterInput } from '../api/parliament-agenda-api.live'
import { AGENDA_POINTS_FIRST, fetchAgendaPoints } from '../api/parliament-agenda-points-api'
import type { ParliamentAgendaSearch } from '../lib/agenda-format'
import { PARLIAMENT_QUERY_KEY } from './parliament-hub-queries'
import { useParliamentAgendas } from './use-parliament-data'

/**
 * The reads of the "Ordinea de zi" list (`/parlament/agenda`): one page of agendas, and the newest agenda's first
 * debate points.
 */

export type AgendaListRead = {
  /** The page read: an anonymous reader is held on the first, whatever the address asks. */
  readonly page: number
  readonly lastPage: number
  readonly total: number | undefined
  readonly agendas: readonly ParliamentAgenda[]
  readonly isLoading: boolean
  /** The read failed for a reason other than a refused page. */
  readonly isFailed: boolean
  /** A later page the API refused, with nothing to keep on screen. */
  readonly isRefused: boolean
  readonly gate: PagingGateState
  readonly hasFilters: boolean
  /** The title search is one of the filters. */
  readonly hasQuery: boolean
  readonly retry: () => void
}

/**
 * The list's filter: the sitting year (never the approval year: 391 agendas carry no approval date) and the title
 * search. No filter is `undefined`, not `{}`: the main page's agenda band reads the first page under that key, so the
 * list finds it in the cache.
 */
export function agendaFilterOf(search: Pick<ParliamentAgendaSearch, 'an' | 'q'>): ParliamentAgendaFilterInput | undefined {
  if (search.an === undefined && search.q === undefined) return undefined
  return { ...(search.an !== undefined ? { sittingYear: search.an } : {}), ...(search.q !== undefined ? { q: search.q } : {}) }
}

/** One page of the list. An anonymous reader is held on the first page (owner, 1 December 2026). */
export function useAgendaList(search: ParliamentAgendaSearch): AgendaListRead {
  const requested = search.pagina ?? 1
  const holdPage = useHoldLaterPage(requested > 1)
  const page = holdPage ? 1 : requested
  const { data, isLoading, isError, error, refetch } = useParliamentAgendas(page, agendaFilterOf(search))
  const total = data?.total
  const lastPage = Math.max(Math.ceil((total ?? 0) / AGENDAS_PAGE_SIZE), 1)
  const agendas = data?.agendas ?? []
  const refused = isError && isAuthRequired(error)
  const gate = usePagingGate({ hasMore: data !== undefined && page < lastPage, error })
  return {
    page,
    lastPage,
    total,
    agendas,
    isLoading,
    isFailed: isError && !refused,
    isRefused: refused && agendas.length === 0,
    gate,
    hasFilters: search.an !== undefined || search.q !== undefined,
    hasQuery: search.q !== undefined,
    retry: () => void refetch(),
  }
}

/**
 * The newest agenda's first debate points: the light read, under its own key (never the agenda page's, which holds
 * the points with their documents).
 */
export function useAgendaPoints(agendaKey: string) {
  return useQuery({
    queryKey: [...PARLIAMENT_QUERY_KEY, 'agenda-points', agendaKey, AGENDA_POINTS_FIRST],
    queryFn: () => fetchAgendaPoints(agendaKey),
    staleTime: 5 * 60 * 1000,
  })
}
