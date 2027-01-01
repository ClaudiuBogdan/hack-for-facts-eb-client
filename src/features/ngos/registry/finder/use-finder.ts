import { useEffect } from 'react'
import { keepPreviousData, useInfiniteQuery, useQueryClient, type InfiniteData } from '@tanstack/react-query'
import type { NgoRegistrySummary } from '@/features/ngos/hub/registry-summary-types'
import { AUTH_SCOPED_META } from '@/lib/auth/auth-scope'
import { isGraphQLInvalidInput } from '@/lib/graphql/graphql-client'
import { PAGE_SIZE, READ_CAP_PAGES, TABLE_PAGE } from '../model'
import { fetchFinderPage, isFinderRefusal, type FinderPage, type FinderRow, type FinderSelection } from './finder-api'
import { finderFilterOf, finderKey, type FinderQuery } from './finder-search'
import type { OwnList } from './own-list/own-list'

const STALE_MS = 5 * 60_000

export interface FinderRead {
  /** The first page: the totals, the counts, the years and the edition. Null before it, and after a read that failed. */
  readonly head: FinderPage | null
  readonly rows: readonly FinderRow[]
  /** The question's organisations in the six groups: the same number shown or hidden, so the switch between the two knows it at once. */
  readonly marked: number
  /** The loaded years, newest first; the last known ones while a new question is read. */
  readonly years: readonly number[]
  /** Rows the table's page needs are on their way. */
  readonly reading: boolean
  readonly failed: boolean
  /** The API no longer lets this visitor ask. */
  readonly refused: boolean
  readonly retry: () => void
}

/** The question as the API takes it, for the list and for the file; the user's own list goes along with each one. */
export function selectionOf(query: FinderQuery, counties: NgoRegistrySummary['counties'], list: OwnList | null): FinderSelection {
  return {
    filter: finderFilterOf(query, counties),
    includeNeighbours: query.neighbours,
    ...(query.hideGroups ? { hideOutOfFocus: true } : {}),
    ...(list ? { ownList: list.groups.map(({ codes }) => codes) } : {}),
  }
}

/** The finder's list, 100 rows a request, as far as the table's page needs and never past 20 requests: the file has them all. */
export function useFinderRead(query: FinderQuery, counties: NgoRegistrySummary['counties'], list: OwnList | null, tablePage: number): FinderRead {
  // The list by its id: its codes stand in no key.
  const keyOf = (asked: FinderQuery) => ['ngo-finder', finderKey(asked), list?.id ?? null] as const
  const result = useInfiniteQuery({
    queryKey: keyOf(query),
    queryFn: ({ pageParam, signal }) =>
      fetchFinderPage(selectionOf(query, counties, list), { first: PAGE_SIZE, after: pageParam, signal }),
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
  const other = useQueryClient().getQueryData<InfiniteData<FinderPage>>(keyOf({ ...query, hideGroups: !query.hideGroups }))
  const { fetchNextPage, isFetching, isError } = result
  useEffect(() => {
    if (short && !isFetching && !isError) void fetchNextPage()
    // The pages read, too: an answer that comes at once leaves everything else as it was.
  }, [short, pages.length, isFetching, isError, fetchNextPage])
  return {
    head: pages[0] ?? null,
    rows,
    marked: (pages[0] ?? other?.pages[0])?.outOfFocusCount ?? 0,
    years: known[0]?.loadedYears ?? [],
    reading: short && !isError,
    failed: isError,
    refused: isError && isFinderRefusal(result.error),
    // A cursor the API refuses is of an older registry export, and stays refused: the list is read from its start.
    retry: () => void (pages.length === 0 || isGraphQLInvalidInput(result.error) ? result.refetch() : fetchNextPage()),
  }
}
