import type { QueryClient } from '@tanstack/react-query'
import { notFound, redirect } from '@tanstack/react-router'
import { createEntityPageSsrDeadline, settleWithinDeadline, type EntityPageSsrDeadline } from '@/features/entities/page-core/bootstrap/entity-page-ssr-deadline'
import { createLogger } from '@/lib/logger'
import { shouldBlockLoaderForSsr } from '@/lib/ssr/loader-blocking'
import { markResponseDegraded } from '@/lib/ssr/page-response'
import type {
  ParliamentAgendaDetail,
  ParliamentBillDetail,
  ParliamentChamber,
  ParliamentCommitteeDetail,
  ParliamentGroup,
  ParliamentMember,
  ParliamentStenogramTranscript,
  ParliamentVoteDetail,
} from '@/schemas/parliament'
import { toVoteDetailChamberParam } from '../lib/formatting'
import { isJointSittingTitle } from '../lib/agenda-format'
import {
  parliamentAgendaQuery,
  parliamentBillQuery,
  parliamentCommitteeQuery,
  parliamentGroupQuery,
  parliamentMemberQuery,
  parliamentSpeechContextQuery,
  parliamentSpeechQuery,
  parliamentTranscriptQuery,
  parliamentVoteQuery,
  type ParliamentRecordQuery,
} from '../hooks/parliament-record-queries'
import { ParliamentStenogramFailureError } from '../lib/parliament-stenogram-error'
import { speechFocusKey } from '../lib/speech-focus'
import { countSittingSpeakers } from '../lib/stenogram-sitting-model'
import { countStenogramContributions } from '../lib/stenogram-speaker-filter'
import { isFinalBillVote } from '../api/graphql/parliament-mappers'
import { isGroupIdentifier, parseMandateKey } from '../api/graphql/parliament-translate'
import type { ParliamentChamberKey, ParliamentRecordFacts } from './parliament-head'

/**
 * What a parliament record route's loader hands its head and headers (gsc-duplicates-20261207).
 *
 * On the server the record is read under the SSR deadline the entity pages use (`ENTITY_PAGE_SSR_DEADLINE_MS`) and put
 * in the request's query cache under the key the page's hook asks for, so the HTML carries the record itself — its
 * name in the title and the H1, its text — and the browser does not read it again. Three outcomes:
 * - the record: its facts for the head (`found`);
 * - no such record (the API's null, a sitting it does not know): a real 404, with the page's own not-found view;
 * - a failed or late read: the shell, as a 503 that is never stored (`degraded`), with no head of the record, so a
 *   crawler retries instead of indexing the shell.
 * A sitting the API knows without its words (`unlisted`) is served, unindexed.
 *
 * In the browser (a client navigation, a hover's preload) the loader starts the read and returns at once; the page
 * renders its own loading state. A record already in the cache still names the page.
 */
export type ParliamentRecordLoad =
  | { readonly status: 'found'; readonly facts: ParliamentRecordFacts }
  | { readonly status: 'unlisted' }
  | { readonly status: 'degraded' }
  | { readonly status: 'client' }

const logger = createLogger('parliament-record-ssr')

type ServerRead<T> = { readonly status: 'found'; readonly record: T } | { readonly status: 'missing' } | { readonly status: 'degraded'; readonly error?: unknown }

async function readOnServer<T>(
  queryClient: QueryClient,
  query: ParliamentRecordQuery<T | null>,
  deadline: EntityPageSsrDeadline | undefined = createEntityPageSsrDeadline(),
): Promise<ServerRead<T>> {
  try {
    const outcome = await settleWithinDeadline(query.queryFn(), deadline)
    if (outcome.status === 'timed-out') {
      logger.warn('Parliament record read passed the SSR deadline', { key: JSON.stringify(query.queryKey) })
      return { status: 'degraded' }
    }
    if (outcome.value === null || outcome.value === undefined) return { status: 'missing' }
    queryClient.setQueryData(query.queryKey, outcome.value)
    return { status: 'found', record: outcome.value }
  } catch (error) {
    return { status: 'degraded', error }
  }
}

const found = (facts: ParliamentRecordFacts): ParliamentRecordLoad => ({ status: 'found', facts })

async function degraded(query: ParliamentRecordQuery<unknown>, error?: unknown): Promise<ParliamentRecordLoad> {
  if (error !== undefined) {
    // The key and the error's kind only: a failed read's message can carry the upstream answer's text.
    logger.warn('Parliament record server read failed', { key: JSON.stringify(query.queryKey), error: error instanceof Error ? error.name : typeof error })
  }
  await markResponseDegraded()
  return { status: 'degraded' }
}

/**
 * One record page: read, seed, and answer with its facts, a 404 or a degraded shell. `missing: 'unlisted'` serves the
 * page unindexed instead of a 404, where the API's null does not prove the record unknown.
 */
async function loadRecordPage<T>(
  queryClient: QueryClient,
  query: ParliamentRecordQuery<T | null>,
  factsOf: (record: T) => ParliamentRecordFacts,
  missing: 'not-found' | 'unlisted' = 'not-found',
): Promise<ParliamentRecordLoad> {
  if (!shouldBlockLoaderForSsr()) {
    const cached = queryClient.getQueryData<T | null>(query.queryKey)
    if (cached) return found(factsOf(cached))
    void queryClient.prefetchQuery({ queryKey: query.queryKey, queryFn: () => query.queryFn(), retry: query.retry })
    return { status: 'client' }
  }
  const read = await readOnServer(queryClient, query)
  if (read.status === 'missing') {
    if (missing === 'unlisted') {
      queryClient.setQueryData(query.queryKey, null)
      return { status: 'unlisted' }
    }
    throw notFound()
  }
  if (read.status === 'degraded') return degraded(query, read.error)
  return found(factsOf(read.record))
}

/** A path segment as the router's links write it (`cdep:8980` → `cdep%3A8980`). */
const segment = (key: string) => encodeURIComponent(key)
const text = (value: string | null | undefined) => (value && value.trim() !== '' ? value.trim() : null)
const chamberKey = (value: string | null | undefined): ParliamentChamberKey | null =>
  value === 'camera' || value === 'camera_deputatilor' || value === 'cdep' ? 'camera' : value === 'senat' || value === 'senate' ? 'senat' : null

export function billFacts(bill: ParliamentBillDetail): ParliamentRecordFacts {
  return {
    kind: 'bill',
    // A bicameral twin names the canonical view: one canonical for one bill.
    path: `/parlament/proiecte/${segment(bill.canonicalBillId ?? bill.billId)}`,
    // „PL-x 690/”: a register number without its year names no bill.
    number: bill.number && bill.number !== bill.billId && !/\/\s*$/u.test(bill.number) ? bill.number : null,
    title: text(bill.longTitle) ?? bill.title,
    summary: text(bill.objectOfRegulation) ?? text(bill.summary),
    status: text(bill.currentStageLabel),
    chamber: bill.originatingChamber,
  }
}

export function voteFacts(vote: ParliamentVoteDetail): ParliamentRecordFacts {
  const chamber = toVoteDetailChamberParam(vote.chamber)
  // One bill can be linked twice, in two roles, and its number said once.
  const bills = new Map<string, string | null>()
  for (const { billId, billNumber } of vote.billLinks ?? []) bills.set(billId, text(billNumber) ?? bills.get(billId) ?? null)
  return {
    kind: 'vote',
    path: `/parlament/voturi/${chamber}/${segment(vote.voteId)}`,
    chamber: vote.chamber,
    title: text(vote.voteSubject) ?? vote.title,
    billNumber: bills.size === 1 ? ([...bills.values()][0] ?? null) : null,
    heldAt: text(vote.heldAt),
    outcome: vote.outcome,
    votesFor: vote.tally.pentru,
    votesAgainst: vote.tally.impotriva,
    abstentions: vote.tally.abtinere ?? null,
    final: vote.chamber !== 'comun' && vote.billLinks.length > 0 && vote.billLinks.every(({ role }) => isFinalBillVote({ linkRole: role })),
  }
}

export function memberFacts(member: ParliamentMember): ParliamentRecordFacts {
  // The live mapper leaves the mandate dates out: the legislature in the mandate key (`2:2024:302`) names the term,
  // so a member's mandates in two terms never share a title.
  const start = text(member.mandateStart)?.slice(0, 4) ?? parseMandateKey(member.memberId).legislature
  const end = text(member.mandateEnd)?.slice(0, 4) ?? null
  return {
    kind: 'member',
    path: `/parlament/membri/${segment(member.memberId)}`,
    name: `${member.firstName} ${member.lastName}`.replace(/\s+/gu, ' ').trim(),
    chamber: member.chamber,
    group: text(member.groupName),
    county: text(member.judetName),
    term: start ? (end && end !== start ? `${start}–${end}` : start) : null,
  }
}

export function sittingFacts(transcript: ParliamentStenogramTranscript): ParliamentRecordFacts {
  const { session } = transcript
  return {
    kind: 'sitting',
    path: `/parlament/stenograme/sedinte/${segment(session.sessionKey)}`,
    chamber: text(session.chamber),
    date: text(session.sessionDate),
    // The page's own figures, from the same transcript: its turns, and its speakers counted as people.
    speeches: transcript.segments.length > 0 ? countStenogramContributions(transcript.segments) : (session.speechCount ?? null),
    speakers: transcript.segments.length > 0 ? countSittingSpeakers(transcript.segments) : (session.speakerCount ?? null),
    // Only a complete transcript is „the full text”: a partial one, or a capture kept as source only, is not.
    partial: session.availability !== 'COMPLETE',
    transcribed: transcript.segments.length > 0,
  }
}

export function committeeFacts(committee: ParliamentCommitteeDetail): ParliamentRecordFacts {
  return {
    kind: 'committee',
    path: `/parlament/comisii/${segment(committee.committeeKey)}`,
    name: committee.name,
    chamber: chamberKey(committee.chamber),
    legislature: text(committee.legislature),
  }
}

export function groupFacts(group: ParliamentGroup): ParliamentRecordFacts {
  return {
    kind: 'group',
    path: `/parlament/grupuri/${segment(group.groupId)}`,
    name: group.name,
    chamber: chamberKey(group.chamber),
  }
}

export function agendaFacts(detail: ParliamentAgendaDetail): ParliamentRecordFacts {
  const { agenda } = detail
  return {
    kind: 'agenda',
    path: `/parlament/agenda/${segment(agenda.agendaKey)}`,
    title: text(agenda.title) ?? text(agenda.approvedDateText) ?? agenda.agendaKey,
    chamber: isJointSittingTitle(agenda.title) ? 'comun' : chamberKey(agenda.chamber),
    date: text(agenda.approvedDate),
    items: typeof agenda.itemCount === 'number' ? agenda.itemCount : null,
    // The bills the agenda names, as its page counts them; `billCount` is only those with a record here.
    bills: typeof agenda.namedBillCount === 'number' ? agenda.namedBillCount : null,
  }
}

export const loadBillPage = (queryClient: QueryClient, billId: string) => loadRecordPage(queryClient, parliamentBillQuery(billId), billFacts)

export const loadVotePage = (queryClient: QueryClient, chamber: ParliamentChamber, voteId: string) =>
  loadRecordPage(queryClient, parliamentVoteQuery(chamber, voteId), voteFacts)

export const loadMemberPage = (queryClient: QueryClient, memberId: string) => loadRecordPage(queryClient, parliamentMemberQuery(memberId), memberFacts)

export const loadCommitteePage = (queryClient: QueryClient, committeeKey: string) =>
  loadRecordPage(queryClient, parliamentCommitteeQuery(committeeKey), committeeFacts)

/**
 * The group in the legislature the address asks for (the latest when it asks for none), as the page reads it. A group
 * with no seats in that term reads as null — a group of earlier terms, not an unknown one — and the page says so and
 * links its other terms: served, unindexed, never a 404. An address that can be no group's is one, before any read.
 */
export async function loadGroupPage(queryClient: QueryClient, groupId: string, legislature?: string): Promise<ParliamentRecordLoad> {
  if (!isGroupIdentifier(groupId)) throw notFound()
  return loadRecordPage(queryClient, parliamentGroupQuery(groupId, legislature), groupFacts, 'unlisted')
}

export const loadAgendaPage = (queryClient: QueryClient, agendaKey: string) => loadRecordPage(queryClient, parliamentAgendaQuery(agendaKey), agendaFacts)

/**
 * One sitting, read whole. The transcript endpoint answers a missing sitting and a sitting kept as source only with
 * their own errors: the first is a 404, the second a page served unindexed (the reader explains it); any other
 * failure is a degraded shell.
 */
export async function loadSittingPage(queryClient: QueryClient, sessionKey: string): Promise<ParliamentRecordLoad> {
  const query = parliamentTranscriptQuery(sessionKey)
  if (!shouldBlockLoaderForSsr()) return loadRecordPage(queryClient, query, sittingFacts)
  const read = await readOnServer(queryClient, query)
  if (read.status === 'found') return found(sittingFacts(read.record))
  if (read.status === 'missing') throw notFound()
  if (read.error instanceof ParliamentStenogramFailureError) {
    if (read.error.failure.kind === 'not_found') throw notFound()
    // Kept as source only: a fact, served unindexed. The projection being down is an outage: degraded, retried.
    // Only a reason the API names as a fact; an absent or unknown one is treated as an outage.
    const { failure } = read.error
    if (failure.kind === 'transcript_unavailable' && (failure.reason === 'source_only' || failure.reason === 'no_public_segments')) return { status: 'unlisted' }
  }
  return degraded(query, read.error)
}

/**
 * `/parlament/stenograme/$speechKey` is the permanent resolver of a shared contribution link, never a page of its
 * own: a key the server places in a sitting answers with a permanent redirect to that sitting (the contribution
 * highlighted when the server proved which one it is), whose canonical is the sitting itself. A key it cannot place
 * falls back to the standalone turn, served unindexed; one with neither is a 404.
 */
export async function loadSpeechPage(queryClient: QueryClient, speechKey: string, lang: 'en' | undefined): Promise<ParliamentRecordLoad> {
  const contextQuery = parliamentSpeechContextQuery(speechKey)
  if (!shouldBlockLoaderForSsr()) {
    void queryClient.prefetchQuery({ queryKey: contextQuery.queryKey, queryFn: () => contextQuery.queryFn(), retry: false })
    return { status: 'client' }
  }
  // One deadline for both reads: the context's miss and the standalone turn together.
  const deadline = createEntityPageSsrDeadline()
  const read = await readOnServer(queryClient, contextQuery, deadline)
  if (read.status === 'degraded') return degraded(contextQuery, read.error)
  if (read.status === 'found') {
    const canonicalKey = speechFocusKey(read.record)
    throw redirect({
      to: '/parlament/stenograme/sedinte/$sessionKey',
      params: { sessionKey: read.record.session.sessionKey },
      search: { ...(canonicalKey ? { interventie: canonicalKey } : {}), ...(lang ? { lang } : {}) },
      statusCode: 301,
    })
  }
  // The canonical lane cannot place the key: the page asks for the standalone turn.
  queryClient.setQueryData(contextQuery.queryKey, null)
  const speechQuery = parliamentSpeechQuery(speechKey)
  const speech = await readOnServer(queryClient, speechQuery, deadline)
  if (speech.status === 'missing') throw notFound()
  if (speech.status === 'degraded') return degraded(speechQuery, speech.error)
  return { status: 'unlisted' }
}
