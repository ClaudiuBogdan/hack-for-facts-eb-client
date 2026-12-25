import { z } from 'zod'
import { graphqlQuery } from '@/lib/graphql/graphql-client'

/**
 * The contracts of PNRR beneficiaries that name the company, as winner or as subcontractor (owner, 25 December 2026):
 * what the beneficiaries declared on the ministry's platform, each with the value of the whole contract. Read by the
 * browser after the page, on its own: a failure leaves out this part and nothing else.
 */

/** The API's page cap, and all a visitor who is not signed in may read: past it the newest are shown, and the total says so. */
const CONTRACTS_READ = 100

const contractSchema = z.object({
  contractorKey: z.string(),
  role: z.string(),
  signedAt: z.string().nullable(),
  beneficiaryName: z.string().nullable(),
  /** The whole contract's value as the buyer declared it, in lei; with or without VAT is not stated. */
  fullContractValue: z
    .string()
    .nullable()
    .transform((value) => {
      const number = value === null ? Number.NaN : Number(value)
      return Number.isFinite(number) ? number : null
    }),
  /** Winning firms on the contract, this one included when it is one. */
  winnerCount: z.number().int().nonnegative(),
  /** Subcontractors and supporters named on it. */
  helperCount: z.number().int().nonnegative(),
  /** The buyer's PNRR project, where the contract ties to exactly one. */
  projectKey: z.string().nullable(),
})
export type CompanyPnrrContract = z.infer<typeof contractSchema>

const pageSchema = z.object({
  totalCount: z.number().int().nonnegative(),
  /** The day the platform was read; null with no contract. */
  capturedAt: z.string().nullable(),
  nodes: z.array(contractSchema),
})
export type CompanyPnrrContracts = z.infer<typeof pageSchema>

const QUERY = `query CompanyPnrrContracts($cui: CUI!, $first: Int!) {
  pnrrFirmContracts(cui: $cui, first: $first) {
    totalCount
    capturedAt
    nodes { contractorKey role signedAt beneficiaryName fullContractValue winnerCount helperCount projectKey }
  }
}`

/** The newest first, as the API orders them. */
export async function fetchCompanyPnrrContracts(cui: string, signal?: AbortSignal): Promise<CompanyPnrrContracts> {
  const answer = await graphqlQuery<{ readonly pnrrFirmContracts: unknown }>(QUERY, { cui, first: CONTRACTS_READ }, { operationName: 'CompanyPnrrContracts', auth: 'none', signal })
  return pageSchema.parse(answer.pnrrFirmContracts)
}
