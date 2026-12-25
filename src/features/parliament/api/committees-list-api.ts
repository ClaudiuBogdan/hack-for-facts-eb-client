import { GraphQLRequestError, graphqlQuery } from '@/lib/graphql/graphql-client'
import type { ParliamentCommittee } from '@/schemas/parliament'
import { isParliamentMockEnabled } from '../lib/mock-mode'
import { foldText } from '../lib/text-fold'
import { mapCommittee } from './graphql/parliament-mappers'
import { PARLIAMENT_COMMITTEES_LIST_QUERY, parliamentCommitteesListResponseSchema } from './graphql/committees-list-query'
import { serverReadSignal } from './server-read-deadline'

export type CommitteeChamber = 'camera_deputatilor' | 'senat'

/**
 * One read of the Comisii list. One legislature is read per chamber (the largest chamber of any legislature is 60
 * rows, so one page of 100); "Toate legislaturile" is one read of both chambers, latest legislature first (702 rows,
 * one page of 1000, the owner's exception to the first-page rule).
 */
export type CommitteesListRead = {
  readonly chamber?: CommitteeChamber
  /** A legislature's first year; absent for every legislature (never null: null answers no rows). */
  readonly legislature?: string
  readonly q?: string
  readonly sort: 'NAME' | 'LEGISLATURE_DESC'
  readonly first: number
}

export type CommitteesListPage = {
  readonly committees: readonly ParliamentCommittee[]
  /** More rows than the page held: the list shows them as a part, never as the whole. */
  readonly hasNextPage: boolean
}

/** The request's variables: an unset filter is left out, not sent as null. */
export function committeesListVariables(read: CommitteesListRead): Record<string, string | number> {
  return {
    ...(read.chamber ? { chamber: read.chamber } : {}),
    ...(read.legislature ? { legislature: read.legislature } : {}),
    ...(read.q?.trim() ? { q: read.q.trim() } : {}),
    sort: read.sort,
    first: read.first,
  }
}

async function fetchCommitteesListLive(read: CommitteesListRead): Promise<CommitteesListPage> {
  const data = await graphqlQuery<unknown>(PARLIAMENT_COMMITTEES_LIST_QUERY, committeesListVariables(read), {
    operationName: 'ParliamentCommitteesList',
    signal: serverReadSignal(),
  })
  const connection = parliamentCommitteesListResponseSchema.parse(data).parliamentCommittees
  if (!connection) throw new GraphQLRequestError('parliamentCommittees returned null', { query: 'parliamentCommittees' })
  return { committees: connection.edges.map((edge) => mapCommittee(edge.node)), hasNextPage: connection.pageInfo.hasNextPage }
}

/** The server's name search, for the mock: every word of the search, diacritics and case aside. */
export function committeeNameMatches(name: string, q: string | undefined): boolean {
  const words = foldText(q ?? '')
    .split(/\s+/u)
    .filter(Boolean)
  const folded = foldText(name)
  return words.every((word) => folded.includes(word))
}

async function fetchCommitteesListMock(read: CommitteesListRead): Promise<CommitteesListPage> {
  const { fetchParliamentCommitteesMock } = await import('./parliament-api.mock')
  const { committees } = await fetchParliamentCommitteesMock({
    ...(read.chamber ? { chamber: read.chamber } : {}),
    ...(read.legislature ? { legislature: read.legislature } : {}),
  })
  const matched = committees.filter((committee) => committeeNameMatches(committee.name, read.q))
  const ordered =
    read.sort === 'LEGISLATURE_DESC' ? [...matched].sort((left, right) => (right.legislature ?? '').localeCompare(left.legislature ?? '')) : matched
  return { committees: ordered.slice(0, read.first), hasNextPage: ordered.length > read.first }
}

export async function fetchCommitteesList(read: CommitteesListRead): Promise<CommitteesListPage> {
  return isParliamentMockEnabled() ? fetchCommitteesListMock(read) : fetchCommitteesListLive(read)
}
