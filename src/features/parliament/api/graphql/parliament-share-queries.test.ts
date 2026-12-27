import { describe, expect, it } from 'vitest'
import { PARLIAMENT_BILL_SHARE_QUERY, PARLIAMENT_VOTE_SHARE_QUERY } from './parliament-share-queries'

/** What a query asks for, on one line. The schemas take a missing field for an absent one, so a card would fall silent and no other test would notice. */
const asked = (query: string) => query.replace(/\s+/gu, ' ')

describe('the reads of the share pictures of a vote and of a bill', () => {
  it('ask for the steps by which the record says what a vote decided, whose record that is, and for the dossier that makes two records one bill', () => {
    expect(asked(PARLIAMENT_VOTE_SHARE_QUERY)).toContain(
      'voteLinks { billKey role resolutionStatus bill { title lawCharacter dossierBillKeys canonicalBillKey events { sourceBillKey eventDate chamberCode stepKind description voteIdv links { targetKey } } } }',
    )
    expect(asked(PARLIAMENT_VOTE_SHARE_QUERY)).toContain('voteKey chamber voteDate voteSubject outcome tally { pentru impotriva abtinere nuAVotat }')
  })

  it('ask for the steps of a bill, the chamber that decides, its votes and the day of its record', () => {
    expect(asked(PARLIAMENT_BILL_SHARE_QUERY)).toContain('events { eventDate chamberCode stepKind description } voteLinks { role vote { voteDate } }')
    expect(asked(PARLIAMENT_BILL_SHARE_QUERY)).toContain('decisionChamber dossierBillKeys sourceUpdatedAt')
  })
})
