import type { ParliamentVoteBillLink, VoteChamber } from '@/schemas/parliament'
import { isFinalBillVote } from '../api/graphql/parliament-mappers'
import { roleContradictsSubject } from './final-vote-record'

const isSenateRecord = (link: ParliamentVoteBillLink) => link.billId.startsWith('senat:')
const isSameBill = (left: ParliamentVoteBillLink, right: ParliamentVoteBillLink) =>
  left.billId === right.billId || left.dossierBillIds?.includes(right.billId) === true || right.dossierBillIds?.includes(left.billId) === true

/**
 * What the vote was for, from all records of one bill: a final vote if either says so and the vote's own subject does not
 * say the opposite. Where one names an adoption and the other a rejection, and the subject decides nothing, the rejection
 * stands: without a subject that confirms it, it gives no verdict (`getFinalBillVoteVerdict`), only „Vot final".
 */
function roleOf(roles: readonly (string | undefined)[], voteSubject: string | undefined): string | undefined {
  const isFinal = (role: string | undefined) => isFinalBillVote({ linkRole: role })
  const finals = roles.filter((role) => isFinal(role) && !roleContradictsSubject(role, voteSubject))
  const named = roles.find((role) => role !== undefined && role !== 'unknown' && !isFinal(role))
  return finals.find((role) => role === 'final_rejection') ?? finals[0] ?? named ?? roles[0]
}

/**
 * A vote's bills, each once. A bill that went through both chambers is held as two records, the Chamber's and the
 * Senate's, and a vote is linked to both: the record of the chamber that voted stands for the bill, with what only the
 * other one says. In a joint sitting the first record stands.
 */
export function billsOfVote(links: readonly ParliamentVoteBillLink[], chamber: VoteChamber, voteSubject: string | undefined): readonly ParliamentVoteBillLink[] {
  const bills: ParliamentVoteBillLink[][] = []
  for (const link of links) {
    const known = bills.find((records) => records.some((record) => isSameBill(record, link)))
    if (known) known.push(link)
    else bills.push([link])
  }
  return bills.map((records) => {
    const own = (chamber === 'comun' ? undefined : records.find((record) => isSenateRecord(record) === (chamber === 'senat'))) ?? records[0]!
    const inOrder = [own, ...records.filter((record) => record !== own)]
    const first = (key: 'billNumber' | 'billTitle') => inOrder.find((record) => record[key] !== undefined)?.[key]
    return { ...own, billNumber: first('billNumber'), billTitle: first('billTitle'), role: roleOf(inOrder.map((record) => record.role), voteSubject) }
  })
}
