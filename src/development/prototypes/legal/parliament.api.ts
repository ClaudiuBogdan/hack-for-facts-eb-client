import { graphqlQuery } from '@/lib/graphql/graphql-client'

export type LineageBill = { readonly billKey: string; readonly isCanonical: boolean; readonly canonicalBillKey: string | null; readonly title: string; readonly plxNumber: string | null; readonly plxYear: number | null; readonly senateNumber: string | null; readonly senateYear: number | null }
export type LineageVote = { readonly voteKey: string; readonly chamber: string; readonly voteDate: string | null; readonly role: string; readonly outcome: string; readonly tally: { readonly pentru: number | null; readonly impotriva: number | null; readonly abtinere: number | null; readonly nuAVotat: number | null } | null }
export type Lineage = { readonly bills: readonly LineageBill[]; readonly votes: readonly LineageVote[] }

const QUERY = /* GraphQL */ `
  query ActParliament($id: ID!) {
    parliamentActLineage(actId: $id) {
      bills { billKey isCanonical canonicalBillKey title plxNumber plxYear senateNumber senateYear }
      votes { voteKey chamber voteDate role outcome tally { pentru impotriva abtinere nuAVotat } }
    }
  }
`

export async function fetchLineage(actId: string, signal?: AbortSignal): Promise<Lineage | null> {
  const data = await graphqlQuery<{ parliamentActLineage: Lineage | null }>(QUERY, { id: actId }, { operationName: 'ActParliament', auth: 'none', signal })
  return data.parliamentActLineage
}

const senateNumber = (number: string, year: number | null) => `L${number.replace(/^L/iu, '')}${year === null ? '' : `/${year}`}`

/** One entry per canonical bill, the other chamber's view folded into it: its title and every number it has. */
export function billsOf(lineage: Lineage) {
  return lineage.bills
    .filter((bill) => bill.isCanonical)
    .map((bill) => {
      const views = [bill, ...lineage.bills.filter((one) => one.canonicalBillKey === bill.billKey)]
      const plx = views.filter((one) => one.plxNumber !== null).map((one) => `PL-x ${one.plxNumber}${one.plxYear === null ? '' : `/${one.plxYear}`}`)
      const senate = views.filter((one) => one.senateNumber !== null).map((one) => senateNumber(one.senateNumber!, one.senateYear))
      return { billKey: bill.billKey, title: bill.title, numbers: [...new Set([...plx, ...senate])] }
    })
}

/** The final votes once each (the API repeats one per chamber's view of the bill), oldest first. */
export function votesOf(lineage: Lineage): readonly LineageVote[] {
  const byKey = new Map(lineage.votes.map((vote) => [vote.voteKey, vote]))
  return [...byKey.values()].sort((a, b) => (a.voteDate ?? '').localeCompare(b.voteDate ?? ''))
}
