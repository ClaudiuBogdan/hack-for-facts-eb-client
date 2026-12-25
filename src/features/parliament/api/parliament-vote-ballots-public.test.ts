/**
 * One vote's ballots are that record's own content, public in full (owner clarification of the
 * 1 December 2026 paging rule): the vote page reads every ballot page as it reads the first, with
 * no session, so a reader who is not signed in sees the whole member list. The vote LIST and a
 * member's voting history stay gated: their later pages still carry the signed-in visitor's token.
 *
 * Exercised through the real transport (`graphqlQuery`), over a fetch that answers the way the
 * API does once the ballots are open: 100 rows a page, whatever page size is asked.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/logger', () => ({
  createLogger: vi.fn(() => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() })),
}))
vi.mock('@/config/env', () => ({ getApiBaseUrl: vi.fn(() => 'https://api.example.com') }))

import { configureBrowserApi } from '@/lib/api/request-credentials'
import {
  fetchParliamentMemberVotingHistoryLive,
  fetchParliamentVoteDetailLive,
  fetchParliamentVotesLive,
} from './parliament-api.live'

/** The live example: cdep:37540 has 268 public ballots. */
const VOTE_KEY = 'cdep:37540'
const BALLOT_COUNT = 268
const SERVED_PAGE = 100

const ballotEdge = (rowIndex: number) => ({
  node: {
    positionKey: `${VOTE_KEY}#${rowIndex}`,
    rowIndex,
    memberName: `Deputat ${rowIndex}`,
    groupName: 'PSD',
    choice: 'pentru',
    positionStatus: 'confirmed',
    observationCount: 1,
    observedChoices: ['pentru'],
    mandateKey: null,
    matchMethod: null,
    constituencyName: null,
  },
})

/** One served page of ballots from an opaque offset cursor, as the API pages a vote's ballots. */
function ballotsFrom(after: string | undefined) {
  const start = after ? Number(after) : 0
  const end = Math.min(start + SERVED_PAGE, BALLOT_COUNT)
  return {
    edges: Array.from({ length: end - start }, (_, index) => ballotEdge(start + index)),
    pageInfo: { hasNextPage: end < BALLOT_COUNT, endCursor: end < BALLOT_COUNT ? String(end) : null },
  }
}

function voteDetail(after?: string) {
  return {
    voteKey: VOTE_KEY,
    chamber: 'camera_deputatilor',
    voteDate: '2025-06-18',
    title: 'Proiect de lege',
    outcome: 'adoptat',
    divisionNumber: 1,
    billKey: null,
    tally: { pentru: BALLOT_COUNT, impotriva: 0, abtinere: 0, nuAVotat: 0, present: BALLOT_COUNT },
    groupBreakdown: [
      { groupName: 'PSD', pentru: BALLOT_COUNT, impotriva: 0, abtinere: 0, nuAVotat: 0, conflicting: 0, unknown: 0 },
    ],
    ballots: ballotsFrom(after),
  }
}

type Sent = { readonly operation: string; readonly variables: Record<string, unknown>; readonly authorization: string | null }

function jsonResponse(body: unknown): Response {
  return { ok: true, status: 200, statusText: 'OK', text: vi.fn().mockResolvedValue(JSON.stringify(body)) } as unknown as Response
}

describe('a vote’s ballots are read in full without a session', () => {
  const sent: Sent[] = []
  const getBearer = vi.fn(async () => 'token')

  beforeEach(() => {
    sent.length = 0
    getBearer.mockClear()
    // A browser with a signed-in session available: a gated read would ask for its token.
    configureBrowserApi({ getBearer })
    vi.stubGlobal('fetch', vi.fn(async (_url: string, init: RequestInit) => {
      const { query, variables } = JSON.parse(String(init.body)) as { query: string; variables: Record<string, unknown> }
      const operation = /\bquery\s+(\w+)/u.exec(query)?.[1] ?? ''
      sent.push({ operation, variables, authorization: new Headers(init.headers).get('authorization') })
      const after = typeof variables.after === 'string' ? variables.after : undefined
      if (operation === 'ParliamentVote') return jsonResponse({ data: { parliamentVote: voteDetail() } })
      if (operation === 'ParliamentVoteBallots') return jsonResponse({ data: { parliamentVote: { ballots: ballotsFrom(after) } } })
      if (operation === 'ParliamentVotes') {
        return jsonResponse({ data: { parliamentVotes: { total: 0, totalEstimated: false, edges: [], pageInfo: { hasNextPage: false, endCursor: null } } } })
      }
      if (operation === 'ParliamentMemberVotes') return jsonResponse({ data: { parliamentMember: null } })
      throw new Error(`unexpected operation ${operation}`)
    }))
  })

  it('follows the ballots cursor to the end, every page public, and maps all 268 members', async () => {
    const detail = await fetchParliamentVoteDetailLive('camera', VOTE_KEY)

    expect(detail?.memberVotes).toHaveLength(BALLOT_COUNT)
    expect(new Set(detail?.memberVotes.map((vote) => vote.ballotKey)).size).toBe(BALLOT_COUNT)
    expect(sent.map((request) => request.operation)).toEqual(['ParliamentVote', 'ParliamentVoteBallots', 'ParliamentVoteBallots'])
    expect(sent.map((request) => request.variables.after ?? null)).toEqual([null, '100', '200'])
    expect(sent.map((request) => request.authorization)).toEqual([null, null, null])
    expect(getBearer).not.toHaveBeenCalled()
  })

  it('reads from the bill’s own steps whose record says that the vote adopted it, and keeps only the answer', async () => {
    expect(await fetchParliamentVoteDetailLive('camera', VOTE_KEY)).toMatchObject({ adoptionRecord: null })
    const query = JSON.parse(String(vi.mocked(fetch).mock.calls[0]![1]!.body)).query.replace(/\s+/gu, ' ')
    // The schema takes a missing field for an absent one: without these the page would fall silent, and nothing else would notice.
    expect(query).toContain('dossierBillKeys events { sourceBillKey eventDate chamberCode stepKind description voteIdv links { targetKey } }')
    const events = [{ sourceBillKey: '1', eventDate: '2025-06-18', chamberCode: 'CD', stepKind: 'adopted', description: 'adoptat de Camera Deputatilor', voteIdv: null, links: [] }]
    const bill = { billKey: '1', title: 'Proiect de lege', plxNumber: null, plxYear: null, senateNumber: null, senateYear: null, dossierBillKeys: ['1'], events }
    vi.mocked(fetch).mockResolvedValueOnce(jsonResponse({ data: { parliamentVote: { ...voteDetail('200'), voteLinks: [{ billKey: '1', role: 'final_adoption', resolutionStatus: 'linked', bill }] } } }))
    const detail = await fetchParliamentVoteDetailLive('camera', VOTE_KEY)
    expect(detail).toMatchObject({ adoptionRecord: 'cdep.ro' })
    expect(JSON.stringify(detail)).not.toContain('adoptat de Camera')
  })

  it('still reads a later page of the vote list and of a member’s votes as the signed-in visitor', async () => {
    await fetchParliamentVotesLive({}, 'votes-cursor')
    await fetchParliamentMemberVotingHistoryLive('2:2024:1', 'member-cursor')

    expect(sent.map((request) => [request.operation, request.authorization])).toEqual([
      ['ParliamentVotes', 'Bearer token'],
      ['ParliamentMemberVotes', 'Bearer token'],
    ])
  })

  it('reads the first page of the vote list without a session', async () => {
    await fetchParliamentVotesLive({})

    expect(sent.map((request) => [request.operation, request.authorization])).toEqual([['ParliamentVotes', null]])
    expect(getBearer).not.toHaveBeenCalled()
  })
})
