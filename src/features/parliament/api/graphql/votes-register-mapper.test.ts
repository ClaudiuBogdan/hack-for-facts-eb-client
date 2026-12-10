import { describe, expect, it } from 'vitest'
import { mapBillRelatedVotes, mapMemberVotingHistory, mapVoteListItem } from './parliament-mappers'
import type { RawParliamentVoteListNode } from './parliament-queries'
import { voteKindCountVariables } from './votes-kind-counts'

function node(overrides: Partial<RawParliamentVoteListNode> = {}): RawParliamentVoteListNode {
  return {
    voteKey: 'cdep:1',
    chamber: 'camera_deputatilor',
    voteDate: '2026-12-07',
    title: 'Proiect',
    outcome: 'adoptat',
    divisionNumber: 4,
    billKey: null,
    tally: { pentru: 100, impotriva: 20, abtinere: 1, nuAVotat: 2, present: 123 },
    ...overrides,
  }
}

describe('the vote mapper (no made-up date)', () => {
  it('keeps the served day, the printed clock and the tally relation', () => {
    const vote = mapVoteListItem(node({ voteDateTimeText: ' 07.12.2026 12:19 ', tallyRelation: 'for_exceeds_against' }))
    expect(vote.heldAt).toBe('2026-12-07T00:00:00+03:00')
    expect(vote.heldAtSourceText).toBe('07.12.2026 12:19')
    expect(vote.tallyRelation).toBe('for_exceeds_against')
  })

  it('gives a vote the API serves no date for no date, never 1 January 1970', () => {
    const vote = mapVoteListItem(node({ voteKey: 'cdep:2', voteDate: null }))
    expect(vote.heldAt).toBeNull()
    expect(vote.tallyRelation).toBeUndefined()
  })

  it('drops a tally relation it does not know', () => {
    expect(mapVoteListItem(node({ voteKey: 'cdep:3', tallyRelation: 'adoptat' })).tallyRelation).toBeUndefined()
  })

  it('gives no date in a member history either', () => {
    const history = mapMemberVotingHistory(
      '1:2024:1',
      [{ positionKey: 'p1', voteKey: 'cdep:1', chamber: 'camera_deputatilor', title: 'X', voteDate: null, choice: 'pentru', positionStatus: 'confirmed', observationCount: 1, observedChoices: [], outcome: 'adoptat' } as never],
      1,
      { hasNextPage: false, endCursor: null },
    )
    expect(history.votes[0]!.heldAt).toBeNull()
  })

  it("sorts a bill's undated votes after the dated ones", () => {
    const raw = {
      voteLinks: [],
      relatedVotes: [
        { ...node({ voteKey: 'cdep:a', voteDate: null }), voteSubject: null },
        { ...node({ voteKey: 'cdep:b', voteDate: '2026-01-01' }), voteSubject: null },
        { ...node({ voteKey: 'cdep:c', voteDate: '2026-03-01' }), voteSubject: null },
      ],
    }
    const votes = mapBillRelatedVotes(raw as never)
    expect(votes.map((entry) => [entry.voteId, entry.heldAt?.slice(0, 10) ?? null])).toEqual([
      ['cdep:c', '2026-03-01'],
      ['cdep:b', '2026-01-01'],
      ['cdep:a', null],
    ])
  })
})

describe('voteKindCountVariables', () => {
  it("gives each kind the list's whole filter with its own kind", () => {
    const variables = voteKindCountVariables({ chamber: 'senat', from: '2026-06-01', grupVot: 'PSD', alegere: 'pentru', q: 'buget', tipVot: ['amendment'], pageSize: 50 })
    expect(variables.legislative).toEqual({
      chamber: { eq: 'senat' },
      voteDate: { gte: '2026-06-01' },
      q: { contains: 'buget' },
      groupVote: { group: 'PSD', choice: 'pentru' },
      kind: { in: ['legislative'] },
    })
    expect(variables.unclassified.kind).toEqual({ in: ['unclassified'] })
  })
})
