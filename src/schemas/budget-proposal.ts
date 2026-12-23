import { z } from 'zod'

// The source stores integer lei as text. Never coerce an unpublished cell to zero.
const lei = z.string().regex(/^\d+$/).transform(Number).pipe(z.int().nonnegative())
const code = z.string().regex(/^\d{2}$/)
const link = z.url({ protocol: /^https$/ })
const columns = <T extends z.ZodType>(value: T) =>
  z.object({
    initial26: value,
    old27: value,
    prelim26: value,
    draft27: value,
  })
const citation = z.object({ url: link, page: z.int().positive() })
const line = citation.extend({ annex: z.string(), row: z.int().positive() })
const entry = z.object({
  code,
  name: z.string(),
  valuesRon: columns(lei),
  original2026: z.object({ member: z.string(), row: z.int().positive() }),
  filed2027: line,
})
const allocation = z.object({
  function: code,
  authority: code,
  valuesRon: columns(lei.nullable()),
  filed2027: line.nullable(),
  xml2026Row: z.int().positive().nullable(),
})

export const budgetProposalSchema = z.object({
  release: z.literal('ro-bs-2027-asumare-20261223-r1'),
  stage: z.literal('RESPONSIBILITY_PROPOSAL'),
  asOf: z.iso.datetime({ offset: true }),
  docket: z.object({ deposited: z.literal('2026-12-21'), assumed: z.literal('2026-12-23'), senate_url: link, chamber_url: link }),
  law2026: z.object({ url: link, law: link }),
  bill: z.object({ url: link }),
  stateBudget: z.object({
    credit: z.literal('BUDGET_CREDITS'),
    scope: z.literal('STATE_BUDGET'),
    funding: z.literal('A'),
    expenditureRon: columns(lei),
    sources: z.array(citation).min(2),
    functions: z.array(entry),
    authorities: z.array(entry),
    crosswalk: z.array(allocation),
  }),
  consolidated: z.object({
    proposalRon: z.object({ revenue: lei, expenditure: lei, deficit: lei, investment: lei }),
    preliminary2026Ron: z.object({ investment: lei, expenditure: lei }),
    sources: z.array(citation).min(2),
  }),
})

export type BudgetEntry = z.output<typeof entry>
export type Allocation = z.output<typeof allocation>
export type BudgetSource = z.output<typeof line>
