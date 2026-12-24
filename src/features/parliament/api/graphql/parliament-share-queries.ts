import { z } from 'zod'

/**
 * The reads of the share pictures of a vote and of a bill: one request each, without the ballots, the documents and the initiators the
 * pages also read. The steps of a bill hold the chambers' own words on what was decided, and on which text.
 */
const STEP_FIELDS = 'eventDate chamberCode stepKind description voteIdv links { targetKey }'

export const PARLIAMENT_VOTE_SHARE_QUERY = /* GraphQL */ `
  query ParliamentVoteShare($voteKey: ID!) {
    parliamentVote(voteKey: $voteKey) {
      voteKey chamber voteDate voteSubject outcome
      tally { pentru impotriva abtinere nuAVotat }
      voteLinks { billKey role resolutionStatus bill { title lawCharacter dossierBillKeys canonicalBillKey events { ${STEP_FIELDS} } } }
    }
  }
`

export const PARLIAMENT_BILL_SHARE_QUERY = /* GraphQL */ `
  query ParliamentBillShare($billKey: ID!) {
    parliamentBill(billKey: $billKey) {
      billKey title plxNumber plxYear senateNumber senateYear statusText finalLawNumber finalLawYear decisionChamber dossierBillKeys sourceUpdatedAt
      events { eventDate chamberCode stepKind description }
      voteLinks { role vote { voteDate } }
    }
  }
`

const text = z.string().nullish()
const number = z.union([z.string(), z.number()]).nullish()
const count = z.number().nullish()

const billStepSchema = z.object({ eventDate: text, chamberCode: text, stepKind: text, description: text })
export type BillShareStep = z.infer<typeof billStepSchema>

const voteStepSchema = billStepSchema.extend({ voteIdv: number, links: z.array(z.object({ targetKey: text })).nullish() })

export const parliamentVoteShareSchema = z.object({
  voteKey: z.string(),
  chamber: text,
  voteDate: text,
  voteSubject: text,
  outcome: text,
  tally: z.object({ pentru: count, impotriva: count, abtinere: count, nuAVotat: count }),
  voteLinks: z
    .array(
      z.object({
        billKey: text,
        role: text,
        resolutionStatus: text,
        bill: z.object({ title: text, lawCharacter: text, dossierBillKeys: z.array(z.string()).nullish(), canonicalBillKey: text, events: z.array(voteStepSchema).nullish() }).nullish(),
      }),
    )
    .nullish(),
})
/** A vote as its share picture reads it. */
export type ParliamentVoteShare = z.infer<typeof parliamentVoteShareSchema>

export const parliamentBillShareSchema = z.object({
  billKey: z.string(),
  title: text,
  plxNumber: number,
  plxYear: number,
  senateNumber: number,
  senateYear: number,
  statusText: text,
  finalLawNumber: number,
  finalLawYear: number,
  decisionChamber: text,
  dossierBillKeys: z.array(z.string()).nullish(),
  /** When the record was read at the source; the votes are read daily. */
  sourceUpdatedAt: text,
  events: z.array(billStepSchema).nullish(),
  voteLinks: z.array(z.object({ role: text, vote: z.object({ voteDate: text }).nullish() })).nullish(),
})
/** A bill as its share picture reads it. */
export type ParliamentBillShare = z.infer<typeof parliamentBillShareSchema>
