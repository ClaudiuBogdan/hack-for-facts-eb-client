import { graphqlQuery } from '@/lib/graphql/graphql-client'
import { legalActParliamentSchema, type LegalActFinalVote, type LegalActParliament } from '@/schemas/legal-act-parliament'

/**
 * A law's way through Parliament: its bills and final votes, from the parliament module's `parliamentActLineage`, which
 * answers for laws only (null for any other act). A read of its own, after the act has drawn.
 */
const ACT_PARLIAMENT_QUERY = /* GraphQL */ `
  query LegalActParliament($actId: ID!) {
    parliamentActLineage(actId: $actId) {
      bills {
        billKey
        isCanonical
        canonicalBillKey
        title
        plxNumber
        plxYear
        senateNumber
        senateYear
        voteLinks {
          voteKey
          vote {
            voteSubject
          }
        }
      }
      votes {
        voteKey
        chamber
        voteDate
        role
        tally {
          pentru
          impotriva
          abtinere
          nuAVotat
        }
      }
    }
  }
`

type RawBill = {
  readonly billKey: string
  readonly isCanonical: boolean
  readonly canonicalBillKey: string | null
  readonly title: string | null
  readonly plxNumber: string | null
  readonly plxYear: number | null
  readonly senateNumber: string | null
  readonly senateYear: number | null
  readonly voteLinks?: readonly { readonly voteKey: string; readonly vote: { readonly voteSubject: string | null } | null }[]
}
type RawVote = {
  readonly voteKey: string
  readonly chamber: string
  readonly voteDate: string | null
  readonly role: string
  readonly tally: { readonly pentru: number | null; readonly impotriva: number | null; readonly abtinere: number | null; readonly nuAVotat: number | null } | null
}

const CHAMBERS: Readonly<Record<string, LegalActFinalVote['chamber']>> = { senat: 'senat', camera_deputatilor: 'camera', comun: 'comun' }

/**
 * What was on the floor. The role is derived upstream and has been wrong (`roleContradictsSubject` in the parliament
 * feature), so the vote's own subject decides what may be said:
 * - a rejected amendment is no final vote, whatever its role: left out;
 * - to reject the bill, only when the subject says so, on a bill that is not itself about rejecting an ordinance, and not
 *   on the President's request to look again: in both, „pentru" can be for the law;
 * - to adopt it, unless the subject speaks of rejecting;
 * - anything else is a final vote whose „pentru" is not clear.
 */
function motionOf(roles: ReadonlySet<string>, voteSubject: string | null, bills: readonly RawBill[]): LegalActFinalVote['motion'] | null {
  const adoption = roles.has('final_adoption')
  const rejection = roles.has('final_rejection')
  if (!adoption && !rejection) return null
  const subject = voteSubject ?? ''
  const saysRejected = /respin/iu.test(subject)
  if (saysRejected && /amend/iu.test(subject)) return null
  if (adoption) return rejection || saysRejected ? 'unclear' : 'adoption'
  const plainBill = bills.every((bill) => bill.title !== null && !/respinger/iu.test(bill.title))
  return saysRejected && plainBill && !/reexam/iu.test(subject) ? 'rejection' : 'unclear'
}

/** The Chamber's number as „PL-x 320/2025"; the Senate's, served as „628" or „L214", as „L628/2015". None without its year. */
const numbersOf = (views: readonly RawBill[]) => [
  ...new Set([
    ...views.flatMap((view) => (view.plxNumber === null || view.plxYear === null ? [] : [`PL-x ${view.plxNumber}/${view.plxYear}`])),
    ...views.flatMap((view) => (view.senateNumber === null || view.senateYear === null ? [] : [`L${view.senateNumber.replace(/^L/iu, '')}/${view.senateYear}`])),
  ]),
]

/** Each bill once: the other chamber's view is folded into its main one, or stands for it when that one did not come. */
function billsOf(raw: readonly RawBill[]) {
  const keys = new Set(raw.map((bill) => bill.billKey))
  return raw
    .filter((bill) => bill.isCanonical || bill.canonicalBillKey === null || !keys.has(bill.canonicalBillKey))
    .map((bill) => {
      const views = [bill, ...raw.filter((view) => view !== bill && view.canonicalBillKey === bill.billKey)]
      const numbers = numbersOf(views)
      return { billKey: bill.billKey, title: views.find((view) => view.title !== null)?.title ?? numbers[0] ?? bill.billKey, numbers }
    })
}

/** The counts, or null when they are not published: a vote nobody cast is not a count of zero. */
function tallyOf(raw: RawVote['tally']): LegalActFinalVote['tally'] {
  if (raw === null || raw.pentru === null || raw.impotriva === null) return null
  const tally = { for: raw.pentru, against: raw.impotriva, abstained: raw.abtinere ?? 0, notVoted: raw.nuAVotat ?? 0 }
  return tally.for + tally.against + tally.abstained > 0 ? tally : null
}

/** Each final vote once (the server repeats one for each view of the bill), oldest first, undated ones last. */
function votesOf(raw: readonly RawVote[], bills: readonly RawBill[]) {
  const links = bills.flatMap((bill) => bill.voteLinks ?? [])
  const votes = [...new Map(raw.map((vote) => [vote.voteKey, vote])).values()].flatMap((vote) => {
    const chamber = CHAMBERS[vote.chamber]
    const roles = new Set(raw.filter((one) => one.voteKey === vote.voteKey).map((one) => one.role))
    const subject = links.find((link) => link.voteKey === vote.voteKey && link.vote?.voteSubject)?.vote?.voteSubject ?? null
    const motion = motionOf(roles, subject, bills)
    return chamber === undefined || motion === null ? [] : [{ voteKey: vote.voteKey, chamber, date: vote.voteDate, motion, tally: tallyOf(vote.tally) }]
  })
  return votes.sort((a, b) => (a.date ?? '9').localeCompare(b.date ?? '9'))
}

export async function fetchLegalActParliamentLive(actId: string, signal?: AbortSignal): Promise<LegalActParliament | null> {
  const data = await graphqlQuery<{ parliamentActLineage: { readonly bills: readonly RawBill[]; readonly votes: readonly RawVote[] } | null }>(
    ACT_PARLIAMENT_QUERY,
    { actId },
    { operationName: 'LegalActParliament', auth: 'none', signal },
  )
  const lineage = data.parliamentActLineage
  if (lineage === null || lineage.bills.length === 0) return null
  return legalActParliamentSchema.parse({ bills: billsOf(lineage.bills), votes: votesOf(lineage.votes, lineage.bills) })
}
