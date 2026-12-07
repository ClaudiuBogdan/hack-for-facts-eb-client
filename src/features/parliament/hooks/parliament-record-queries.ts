import type {
  ParliamentAgendaDetail,
  ParliamentBillDetail,
  ParliamentChamber,
  ParliamentCommitteeDetail,
  ParliamentGroup,
  ParliamentMember,
  ParliamentSpeech,
  ParliamentSpeechContext,
  ParliamentStenogramTranscript,
  ParliamentVoteDetail,
} from '@/schemas/parliament'
import {
  fetchParliamentAgenda,
  fetchParliamentBillDetail,
  fetchParliamentCommittee,
  fetchParliamentGroup,
  fetchParliamentMember,
  fetchParliamentSpeechContext,
  fetchParliamentSpeechDetail,
  fetchParliamentTranscript,
  fetchParliamentVoteDetail,
} from '../api/parliament-api'
import { LATEST_LEGISLATURE } from '../api/graphql/parliament-translate'
import { PARLIAMENT_QUERY_KEY } from './parliament-hub-queries'

/**
 * The record behind each parliament detail page, defined ONCE: its key and its fetch. The page's hook reads it in the
 * browser and the route loader reads it on the server (`../seo/parliament-record-loader.ts`), so what the server puts
 * in the query cache is found under exactly the key the page asks for, and the server's HTML carries the record.
 */
export interface ParliamentRecordQuery<T> {
  readonly queryKey: readonly unknown[]
  readonly queryFn: (context?: { readonly signal?: AbortSignal }) => Promise<T>
  readonly retry?: boolean
}

export function parliamentBillQuery(billId: string): ParliamentRecordQuery<ParliamentBillDetail | null> {
  return { queryKey: [...PARLIAMENT_QUERY_KEY, 'bill', billId], queryFn: () => fetchParliamentBillDetail(billId) }
}

export function parliamentVoteQuery(chamber: ParliamentChamber, voteId: string): ParliamentRecordQuery<ParliamentVoteDetail | null> {
  return { queryKey: [...PARLIAMENT_QUERY_KEY, 'vote', chamber, voteId], queryFn: () => fetchParliamentVoteDetail(chamber, voteId) }
}

export function parliamentMemberQuery(memberId: string): ParliamentRecordQuery<ParliamentMember | null> {
  return { queryKey: [...PARLIAMENT_QUERY_KEY, 'member', memberId], queryFn: () => fetchParliamentMember(memberId) }
}

/**
 * One whole sitting. A failure is a FACT more often than a flake (a missing sitting, a capture kept as source only),
 * so it is never retried behind the reader's back; the reader offers a retry where one helps.
 */
export function parliamentTranscriptQuery(sessionKey: string): ParliamentRecordQuery<ParliamentStenogramTranscript> {
  return {
    queryKey: [...PARLIAMENT_QUERY_KEY, 'transcript', sessionKey],
    queryFn: (context) => fetchParliamentTranscript(sessionKey, { signal: context?.signal }),
    retry: false,
  }
}

export function parliamentSpeechContextQuery(speechKey: string): ParliamentRecordQuery<ParliamentSpeechContext | null> {
  return { queryKey: [...PARLIAMENT_QUERY_KEY, 'speech-context', speechKey], queryFn: () => fetchParliamentSpeechContext(speechKey), retry: false }
}

/** The standalone turn: asked for only once the canonical lane could not place a shared key in a sitting. */
export function parliamentSpeechQuery(speechKey: string): ParliamentRecordQuery<ParliamentSpeech | null> {
  return { queryKey: [...PARLIAMENT_QUERY_KEY, 'speech', speechKey], queryFn: () => fetchParliamentSpeechDetail(speechKey) }
}

export function parliamentCommitteeQuery(committeeKey: string): ParliamentRecordQuery<ParliamentCommitteeDetail | null> {
  return { queryKey: [...PARLIAMENT_QUERY_KEY, 'committee', committeeKey], queryFn: () => fetchParliamentCommittee(committeeKey) }
}

/**
 * A group as it stood in one legislature. The legislature is resolved BEFORE it reaches the key, so `undefined` and
 * the latest term are one cache entry.
 */
export function parliamentGroupQuery(groupId: string, legislature?: string): ParliamentRecordQuery<ParliamentGroup | null> {
  const leg = legislature ?? LATEST_LEGISLATURE
  return { queryKey: [...PARLIAMENT_QUERY_KEY, 'group', groupId, leg], queryFn: () => fetchParliamentGroup(groupId, leg) }
}

export function parliamentAgendaQuery(agendaKey: string): ParliamentRecordQuery<ParliamentAgendaDetail | null> {
  return { queryKey: [...PARLIAMENT_QUERY_KEY, 'agenda', agendaKey], queryFn: () => fetchParliamentAgenda(agendaKey) }
}
