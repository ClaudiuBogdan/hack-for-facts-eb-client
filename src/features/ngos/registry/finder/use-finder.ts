import { useEffect } from 'react'
import { keepPreviousData, useInfiniteQuery } from '@tanstack/react-query'
import type { NgoRegistrySummary } from '@/features/ngos/hub/registry-summary-types'
import { AUTH_SCOPED_META } from '@/lib/auth/auth-scope'
import { PAGE_SIZE, READ_CAP_PAGES, TABLE_PAGE } from '../model'
import { fetchFinderPage, isFinderRefusal, type FinderPage, type FinderRow } from './finder-api'
import { finderFilterOf, finderKey, type FinderQuery } from './finder-search'

const STALE_MS = 5 * 60_000

export interface FinderRead {
  /** The first page: the totals, the counts, the years and the edition. Null before it, and after a read that failed. */
  readonly head: FinderPage | null
  readonly rows: readonly FinderRow[]
  /** The loaded years, newest first; the last known ones while a new question is read. */
  readonly years: readonly number[]
  /** Rows the table's page needs are on their way. */
  readonly reading: boolean
  readonly failed: boolean
  /** The API no longer lets this visitor ask. */
  readonly refused: boolean
  readonly retry: () => void
}

/** The finder's list, 100 rows a request, as far as the table's page needs and never past 20 requests: the file has them all. */
export function useFinderRead(query: FinderQuery, counties: NgoRegistrySummary['counties'], tablePage: number): FinderRead {
  const result = useInfiniteQuery({
    queryKey: ['ngo-finder', finderKey(query)],
    queryFn: ({ pageParam, signal }) =>
      fetchFinderPage({ filter: finderFilterOf(query, counties), includeNeighbours: query.neighbours }, { first: PAGE_SIZE, after: pageParam, signal }),
    initialPageParam: null as string | null,
    getNextPageParam: (page) => (page.pageInfo.hasNextPage ? page.pageInfo.endCursor : undefined),
    // For the years alone: another question's rows and counts are never shown under this one.
    placeholderData: keepPreviousData,
    staleTime: STALE_MS,
    refetchOnWindowFocus: false,
    retry: false,
    meta: AUTH_SCOPED_META,
  })
  const known = result.data?.pages ?? []
  const pages = result.isPlaceholderData ? [] : known
  const rows = pages.flatMap((page) => page.edges.map((edge) => edge.node))
  const short = result.hasNextPage && pages.length > 0 && rows.length < tablePage * TABLE_PAGE && pages.length < READ_CAP_PAGES
  const { fetchNextPage, isFetching, isError } = result
  useEffect(() => {
    if (short && !isFetching && !isError) void fetchNextPage()
    // The pages read, too: an answer that comes at once leaves everything else as it was.
  }, [short, pages.length, isFetching, isError, fetchNextPage])
  return {
    head: pages[0] ?? null,
    rows,
    years: known[0]?.loadedYears ?? [],
    reading: short && !isError,
    failed: isError,
    refused: isError && isFinderRefusal(result.error),
    retry: () => void (pages.length === 0 ? result.refetch() : fetchNextPage()),
  }
}
