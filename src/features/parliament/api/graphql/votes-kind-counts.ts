import { z } from 'zod'
import { graphqlQuery } from '@/lib/graphql/graphql-client'
import type { ParliamentVotesSearch, VoteKind } from '@/schemas/parliament'
import { VOTE_KINDS } from '@/schemas/parliament-search'
import { buildVotesFilter, type ParliamentVotesFilterInput } from './parliament-filters'

/**
 * How many votes each KIND holds under every other filter of the votes list (the chamber, the period, the result, the
 * group's position, the search): one request of six aliased counts, each taking the list's whole filter with its own
 * kind. The server caps a count at 10,000 and says so (`totalEstimated`).
 *
 * A single grouped count (`parliamentVoteKindCounts(filter)`) would be one pass instead of six: that is server PR 2,
 * not approved yet (9 Dec 2026). When it lands, it replaces this document and nothing else.
 */
export const VOTES_KIND_COUNTS_QUERY = /* GraphQL */ `
  query ParliamentVotesKindCounts(
    $legislative: ParliamentVotesFilter
    $amendment: ParliamentVotesFilter
    $procedural: ParliamentVotesFilter
    $chamber_decision: ParliamentVotesFilter
    $attendance: ParliamentVotesFilter
    $unclassified: ParliamentVotesFilter
  ) {
    legislative: parliamentVotes(filter: $legislative, first: 1) {
      total
      totalEstimated
    }
    amendment: parliamentVotes(filter: $amendment, first: 1) {
      total
      totalEstimated
    }
    procedural: parliamentVotes(filter: $procedural, first: 1) {
      total
      totalEstimated
    }
    chamber_decision: parliamentVotes(filter: $chamber_decision, first: 1) {
      total
      totalEstimated
    }
    attendance: parliamentVotes(filter: $attendance, first: 1) {
      total
      totalEstimated
    }
    unclassified: parliamentVotes(filter: $unclassified, first: 1) {
      total
      totalEstimated
    }
  }
`

const rawCountSchema = z.object({
  total: z.number().nullable().optional(),
  totalEstimated: z.boolean().nullable().optional(),
})

const responseSchema = z.object({
  legislative: rawCountSchema,
  amendment: rawCountSchema,
  procedural: rawCountSchema,
  chamber_decision: rawCountSchema,
  attendance: rawCountSchema,
  unclassified: rawCountSchema,
})

/** One kind's count: `estimated` when the server's cap bit (the count is then „over" it). */
export type VoteKindCount = { readonly total: number; readonly estimated: boolean }
export type VoteKindCounts = Readonly<Record<VoteKind, VoteKindCount>>

/** The six filters, each the list's whole filter (without its kinds) and one kind. Pure, for the tests. */
export function voteKindCountVariables(search: ParliamentVotesSearch): Record<VoteKind, ParliamentVotesFilterInput> {
  const { tipVot: _kinds, page: _page, pageSize: _pageSize, ...rest } = search
  const base = buildVotesFilter(rest)
  delete base.kind
  return Object.fromEntries(VOTE_KINDS.map((kind) => [kind, { ...base, kind: { in: [kind] } }])) as Record<VoteKind, ParliamentVotesFilterInput>
}

/**
 * Live only, as the old per-chamber counts: the kinds are the server's classification of the real corpus, and a mock
 * would put made-up numbers beside every choice.
 */
export async function fetchVoteKindCounts(search: ParliamentVotesSearch): Promise<VoteKindCounts> {
  const data = await graphqlQuery<unknown>(VOTES_KIND_COUNTS_QUERY, voteKindCountVariables(search), { operationName: 'parliamentVotesKindCounts' })
  const parsed = responseSchema.parse(data)
  return Object.fromEntries(VOTE_KINDS.map((kind) => [kind, { total: parsed[kind].total ?? 0, estimated: parsed[kind].totalEstimated === true }])) as unknown as VoteKindCounts
}
