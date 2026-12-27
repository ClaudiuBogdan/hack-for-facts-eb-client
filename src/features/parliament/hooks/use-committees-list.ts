import { useQuery, type UseQueryResult } from '@tanstack/react-query'
import type { ParliamentCommittee } from '@/schemas/parliament'
import { fetchCommitteesList, type CommitteesListPage, type CommitteesListRead } from '../api/committees-list-api'
import { COMMITTEES_ALL_LEGISLATURES, type ResolvedCommitteesListSearch } from '../lib/committees-list-search'
import {
  committeeChambersShown,
  committeesChambersView,
  committeesLegislatureSections,
  filterCommittees,
  type CommitteeChamberId,
  type CommitteesChambersView,
  type CommitteesLegislatureSection,
} from '../lib/committees-list-view'
import { PARLIAMENT_QUERY_KEY } from './parliament-hub-queries'

/** One legislature, one chamber: the largest is 60 rows, so one page. */
const CHAMBER_PAGE = 100
/** The whole directory (702 rows on 9 Dec 2026) in one page: the server takes up to 1000. */
const DIRECTORY_PAGE = 1000

export const committeesListQueryKey = (read: CommitteesListRead) => [...PARLIAMENT_QUERY_KEY, 'committees-list', read] as const

export function committeesListQuery(read: CommitteesListRead) {
  return { queryKey: committeesListQueryKey(read), queryFn: () => fetchCommitteesList(read) }
}

/** One chamber's committees in one legislature. */
export function chamberCommitteesRead(chamber: CommitteeChamberId, { legislatura, q }: Pick<ResolvedCommitteesListSearch, 'legislatura' | 'q'>): CommitteesListRead {
  return { chamber, legislature: legislatura, q, sort: 'NAME', first: CHAMBER_PAGE }
}

/**
 * The rows of the last answer stay on screen while a new search is read (no skeleton for every word typed), but only
 * when the search alone changed: another legislature's rows under this legislature's name would be wrong.
 */
function keepWhileSearching(read: CommitteesListRead) {
  return (previous: CommitteesListPage | undefined, previousQuery: { readonly queryKey: readonly unknown[] } | undefined) => {
    const before = previousQuery?.queryKey[2] as CommitteesListRead | undefined
    return before && before.chamber === read.chamber && before.legislature === read.legislature && before.sort === read.sort ? previous : undefined
  }
}

function useCommitteesRead(read: CommitteesListRead, enabled: boolean): UseQueryResult<CommitteesListPage> {
  return useQuery({
    ...committeesListQuery(read),
    placeholderData: keepWhileSearching(read),
    enabled,
  })
}

export type CommitteesFailedRead = {
  /** The chamber whose read failed; none for the whole directory's single read. */
  readonly chamber?: CommitteeChamberId
  readonly retry: () => void
}

export type CommitteesListModel = {
  readonly search: ResolvedCommitteesListSearch
  /** One legislature (a column per chamber), or every legislature (one section each). */
  readonly single: boolean
  /** No answer yet for a read the list shows. */
  readonly isLoading: boolean
  /** A new search is being read; the last answer is still shown. */
  readonly isUpdating: boolean
  /** Reads that failed and have nothing to show, among those the chamber filter shows. */
  readonly failed: readonly CommitteesFailedRead[]
  /** The chambers whose rows are in hand, among those the chamber filter shows. */
  readonly chambers: readonly CommitteeChamberId[]
  readonly view: CommitteesChambersView
  /** "Toate legislaturile" only: one per legislature, the latest first. */
  readonly sections: readonly CommitteesLegislatureSection[]
  /** Committees that pass every filter. */
  readonly total: number
  /** Left out by the type filter only because the data gives them no type. */
  readonly untypedHidden: number
  /** A read held more rows than its page: what is shown is a part. */
  readonly hasMore: boolean
}

/**
 * The Comisii list's reads and what they give. One legislature: one read per chamber, both bound to it (2024: 38 + 33
 * = 71), so a change of chamber or type reads nothing. Every legislature: one read of the whole directory, latest
 * first. The name search is the server's (`q`); the chamber and type filters run over the rows in hand.
 */
export function useCommitteesList(search: ResolvedCommitteesListSearch): CommitteesListModel {
  const single = search.legislatura !== COMMITTEES_ALL_LEGISLATURES
  const camera = useCommitteesRead(chamberCommitteesRead('camera_deputatilor', search), single)
  const senate = useCommitteesRead(chamberCommitteesRead('senat', search), single)
  const directory = useCommitteesRead({ q: search.q, sort: 'LEGISLATURE_DESC', first: DIRECTORY_PAGE }, !single)

  const shownChambers = committeeChambersShown(search.chamber)
  const reads: readonly { readonly chamber?: CommitteeChamberId; readonly query: UseQueryResult<CommitteesListPage> }[] = single
    ? [
        { chamber: 'camera_deputatilor' as const, query: camera },
        { chamber: 'senat' as const, query: senate },
      ].filter((read) => shownChambers.includes(read.chamber))
    : [{ query: directory }]

  const answered = reads.filter((read) => read.query.data !== undefined)
  const chambers = single ? shownChambers.filter((chamber) => answered.some((read) => read.chamber === chamber)) : answered.length > 0 ? shownChambers : []
  const rows: readonly ParliamentCommittee[] = answered.flatMap((read) => read.query.data?.committees ?? [])
  const filtered = filterCommittees(rows, search)

  return {
    search,
    single,
    isLoading: reads.some((read) => read.query.data === undefined && !read.query.isError),
    isUpdating: reads.some((read) => read.query.isPlaceholderData),
    failed: reads
      .filter((read) => read.query.isError && read.query.data === undefined)
      .map((read) => ({ ...(read.chamber ? { chamber: read.chamber } : {}), retry: () => void read.query.refetch() })),
    chambers,
    view: committeesChambersView(filtered.rows, chambers),
    sections: single ? [] : committeesLegislatureSections(filtered.rows, chambers),
    total: filtered.rows.length,
    untypedHidden: filtered.untypedHidden,
    hasMore: answered.some((read) => read.query.data?.hasNextPage === true),
  }
}
