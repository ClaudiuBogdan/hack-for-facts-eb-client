import { describe, expect, it } from 'vitest'
import type { MemberVoteChoice, ParliamentMemberVoteRecord, ParliamentVoteDetail } from '@/schemas/parliament'
import { voteListMismatchNote } from './vote-list-mismatch'

const cast = (choice: MemberVoteChoice, count: number) => Array.from({ length: count }, () => ({ choice }) as ParliamentMemberVoteRecord)
/** A marked vote: what the chamber published, against a list with these positions. */
const vote = (tally: ParliamentVoteDetail['tally'], ...votes: ParliamentMemberVoteRecord[][]) => ({ tallyMismatch: true, tally, memberVotes: votes.flat() })

describe('voteListMismatchNote', () => {
  it('says nothing of a vote the API does not mark, whatever the counts', () => {
    const published = { pentru: 307, impotriva: 0, abtinere: 4, nuAVotat: 0 }
    expect(voteListMismatchNote({ tally: published, memberVotes: cast('pentru', 289) })).toBeUndefined()
    expect(voteListMismatchNote({ tallyMismatch: false, tally: published, memberVotes: [] })).toBeUndefined()
  })

  it('gives both numbers of the one position that differs, also where the list is the longer one', () => {
    expect(voteListMismatchNote(vote({ pentru: 307, impotriva: 0, abtinere: 3, nuAVotat: 0 }, cast('pentru', 289), cast('abtinere', 3)))).toBe(
      'Lista nominală nu se potrivește cu rezultatul publicat al votului: lista are 289 de voturi pentru, rezultatul publicat are 307.',
    )
    expect(voteListMismatchNote(vote({ pentru: 18, impotriva: 0, abtinere: 0, nuAVotat: 0 }, cast('pentru', 19)))).toBe(
      'Lista nominală nu se potrivește cu rezultatul publicat al votului: lista are 19 voturi pentru, rezultatul publicat are 18.',
    )
  })

  it('gives every position that differs, in the order of the page, and leaves out the rest', () => {
    expect(voteListMismatchNote(vote({ pentru: 2, impotriva: 1, abtinere: 0, nuAVotat: 21 }, cast('nu_a_votat', 20), cast('abtinere', 1), cast('pentru', 1), cast('impotriva', 1)))).toBe(
      'Lista nominală nu se potrivește cu rezultatul publicat al votului: lista are 1 vot pentru, rezultatul publicat are 2; lista are 1 abținere, rezultatul publicat are 0; lista are 20 de membri fără vot, rezultatul publicat are 21.',
    )
  })

  it('keeps the sentence without numbers where the page counts no difference', () => {
    expect(voteListMismatchNote(vote({ pentru: 1, impotriva: 0, abtinere: 0, nuAVotat: 0 }, cast('pentru', 1)))).toBe('Lista nominală nu se potrivește cu rezultatul publicat al votului.')
  })
})
