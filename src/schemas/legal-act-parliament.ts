import { z } from 'zod'

/** A law's bill, once: the two chambers' views of it folded together. */
export const legalActBillSchema = z.object({
  billKey: z.string(),
  title: z.string(),
  /** Its numbers in each chamber, as the site prints them: „PL-x 320/2025", „L214/2025". */
  numbers: z.array(z.string()),
})
export type LegalActBill = z.infer<typeof legalActBillSchema>

/** A final vote on the bill, as counted. The counts never say whether it passed: an organic law needs more than a majority. */
export const legalActFinalVoteSchema = z.object({
  voteKey: z.string(),
  chamber: z.enum(['camera', 'senat', 'comun']),
  date: z.string().nullable(),
  /**
   * The motion on the floor: adopting the bill, or rejecting it (where „pentru" is a vote against the bill). Unclear
   * when the data does not settle which of the two „pentru" meant: the figures are then given without a meaning.
   */
  motion: z.enum(['adoption', 'rejection', 'unclear']),
  tally: z.object({ for: z.number(), against: z.number(), abstained: z.number(), notVoted: z.number() }).nullable(),
})
export type LegalActFinalVote = z.infer<typeof legalActFinalVoteSchema>

export const legalActParliamentSchema = z.object({
  bills: z.array(legalActBillSchema).min(1),
  /** Oldest first. Not complete: none before 2006, and gaps after. */
  votes: z.array(legalActFinalVoteSchema),
})
export type LegalActParliament = z.infer<typeof legalActParliamentSchema>
