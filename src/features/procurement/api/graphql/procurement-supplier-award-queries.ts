import { z } from 'zod'
import { CA_ROW_FIELDS, CA_WINDOW_FIELDS, CA_WINNER_FIELDS, caBuyerSchema, caRowSchema, caWindowSchema, caWinnerSchema } from './procurement-contract-award-queries'

/**
 * A supplier's contract awards on its procurement page (PROC-KB0Z step 1,
 * root 28 November 2026), served from procurement v3:
 * - the period's counts (`summary`) and at most six years' (`y0`…`y5`): a
 *   winner summary costs the API about half a second of lookup and a pod has
 *   five procurement connections, so no more (procurement-da-api, 28 November
 *   2026; a per-month series is a later server field);
 * - the period's largest awards, fifty to a page (the API's cap), each with
 *   its buyer and its county, and every winner on it.
 *
 * Every field reads its own snapshot; the caller keeps an answer only when
 * they all name one (`dataAsOf`, `disclosureKey`).
 */

/** Years counted on the page's chart, the newest first back: the API's per-call cost bounds them. */
export const SUPPLIER_AWARD_YEARS = 6
/** One page of the largest awards: the API's cap on `pageSize`. */
export const SUPPLIER_AWARD_PAGE_SIZE = 50
/** Pages of the largest awards read at most. */
export const SUPPLIER_AWARD_PAGES = 2

const BUYER_FIELDS = 'fiscalCode displayKind name countyCode'
const COUNT_FIELDS = `dataAsOf disclosureKey window { ${CA_WINDOW_FIELDS} } recordCount valuedCount identityReviewCount undatedCount`
const PAGE_FIELDS = `dataAsOf disclosureKey window { ${CA_WINDOW_FIELDS} } items { ${CA_ROW_FIELDS} buyer { ${BUYER_FIELDS} } } page pageSize total hasMore depthLimited`

/** The alias of the `index`-th year's counts. */
export const supplierAwardYearAlias = (index: number): string => `y${index}`

/** The period's counts, the years' counts and the first page of the largest awards, in one request. */
export function supplierAwardsQuery(years: number): string {
  const yearVariables = Array.from({ length: years }, (_, index) => `, $${supplierAwardYearAlias(index)}From: Date, $${supplierAwardYearAlias(index)}To: Date`).join('')
  const yearFields = Array.from(
    { length: years },
    (_, index) =>
      `    ${supplierAwardYearAlias(index)}: procurementContractAwardWinnerSummary(winnerFiscalCode: $code, from: $${supplierAwardYearAlias(index)}From, to: $${supplierAwardYearAlias(index)}To) { ${COUNT_FIELDS} }`,
  ).join('\n')
  return /* GraphQL */ `
  query ProcurementSupplierAwards($code: String!, $from: Date, $to: Date${yearVariables}) {
    summary: procurementContractAwardWinnerSummary(winnerFiscalCode: $code, from: $from, to: $to) { ${COUNT_FIELDS} winner { ${CA_WINNER_FIELDS} } }
${yearFields}
    records: procurementContractAwardsByWinner(winnerFiscalCode: $code, from: $from, to: $to, sort: amountDesc, page: 1, pageSize: ${SUPPLIER_AWARD_PAGE_SIZE}) { ${PAGE_FIELDS} }
  }
`
}

/** A later page of the largest awards. */
export const SUPPLIER_AWARDS_MORE_QUERY = /* GraphQL */ `
  query ProcurementSupplierAwardsMore($code: String!, $from: Date, $to: Date, $page: Int!) {
    records: procurementContractAwardsByWinner(winnerFiscalCode: $code, from: $from, to: $to, sort: amountDesc, page: $page, pageSize: ${SUPPLIER_AWARD_PAGE_SIZE}) { ${PAGE_FIELDS} }
  }
`

/**
 * Whether the code won any published award, over every year the API publishes: for the server render's robots line only
 * (`procurement-supplier-ssr.ts`), never shown.
 */
export const SUPPLIER_AWARDS_ANY_QUERY = /* GraphQL */ `
  query ProcurementSupplierAwardsAny($code: String!) {
    summary: procurementContractAwardWinnerSummary(winnerFiscalCode: $code) { dataAsOf recordCount }
  }
`

export const supplierAwardsAnySchema = z.object({ summary: z.object({ dataAsOf: z.string(), recordCount: z.number() }) })

const countsSchema = z.object({
  dataAsOf: z.string(),
  disclosureKey: z.string(),
  window: caWindowSchema,
  recordCount: z.number(),
  valuedCount: z.number(),
  identityReviewCount: z.number(),
  undatedCount: z.number(),
})

const supplierAwardBuyerSchema = caBuyerSchema.extend({ countyCode: z.string().nullable() })

export const supplierAwardPageSchema = z.object({
  dataAsOf: z.string(),
  disclosureKey: z.string(),
  window: caWindowSchema,
  items: z.array(caRowSchema.extend({ buyer: supplierAwardBuyerSchema.nullable() })),
  page: z.number(),
  pageSize: z.number(),
  total: z.number(),
  hasMore: z.boolean(),
  depthLimited: z.boolean(),
})

export const supplierAwardCountsSchema = countsSchema
export const supplierAwardSummarySchema = countsSchema.extend({ winner: caWinnerSchema })
export const supplierAwardsMoreSchema = z.object({ records: supplierAwardPageSchema })

export type RawSupplierAwardCounts = z.infer<typeof countsSchema>
export type RawSupplierAwardSummary = z.infer<typeof supplierAwardSummarySchema>
export type RawSupplierAwardPage = z.infer<typeof supplierAwardPageSchema>
export type RawSupplierAwardRow = RawSupplierAwardPage['items'][number]

/**
 * A supplier's contract-award money (totals v2, the money build): one figure
 * per value kind, never summed, with the request's notes — `withheld_d6`
 * when the build gives the supplier no id (a company seen only in awards,
 * until a later build: procurement-prod, 28 November 2026).
 */
export const SUPPLIER_AWARD_TOTALS_QUERY = /* GraphQL */ `
  query ProcurementSupplierAwardTotals($requests: [ProcurementTotalRequestInput!]!) {
    totals: procurementTotals(requests: $requests) {
      id
      totals { valueKind sumLei recordCount }
      included { valueKinds { key labelRo labelEn } }
      notes { key }
      explanation { textRo textEn }
    }
  }
`

export const supplierAwardTotalsResponseSchema = z.object({
  totals: z
    .array(
      z.object({
        id: z.string(),
        totals: z.array(z.object({ valueKind: z.string(), sumLei: z.string(), recordCount: z.string() })),
        included: z.object({ valueKinds: z.array(z.object({ key: z.string(), labelRo: z.string(), labelEn: z.string() })) }),
        notes: z.array(z.object({ key: z.string() })),
        explanation: z.object({ textRo: z.string(), textEn: z.string() }),
      }),
    )
    .nullable(),
})

export type RawSupplierAwardTotal = NonNullable<z.infer<typeof supplierAwardTotalsResponseSchema>['totals']>[number]
