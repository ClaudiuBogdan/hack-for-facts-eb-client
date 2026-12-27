import { graphqlQuery } from '@/lib/graphql/graphql-client'
import {
  PARLIAMENT_BILL_SHARE_QUERY,
  PARLIAMENT_VOTE_SHARE_QUERY,
  parliamentBillShareSchema,
  parliamentVoteShareSchema,
  type ParliamentBillShare,
  type ParliamentVoteShare,
} from './graphql/parliament-share-queries'

/** One vote for its share picture; null when the API has no such vote. */
export async function fetchParliamentVoteShare(voteKey: string, signal: AbortSignal): Promise<ParliamentVoteShare | null> {
  const data = await graphqlQuery<{ readonly parliamentVote?: unknown }>(PARLIAMENT_VOTE_SHARE_QUERY, { voteKey }, { auth: 'none', operationName: 'parliamentVoteShare', signal })
  return parliamentVoteShareSchema.nullable().parse(data.parliamentVote ?? null)
}

/** One bill for its share picture; null when the API has no such bill. */
export async function fetchParliamentBillShare(billKey: string, signal: AbortSignal): Promise<ParliamentBillShare | null> {
  const data = await graphqlQuery<{ readonly parliamentBill?: unknown }>(PARLIAMENT_BILL_SHARE_QUERY, { billKey }, { auth: 'none', operationName: 'parliamentBillShare', signal })
  return parliamentBillShareSchema.nullable().parse(data.parliamentBill ?? null)
}
