import { z } from 'zod'
import { rawBillSummarySchema } from './parliament-queries'

/**
 * The bills list's two reads (`/parlament/proiecte`, design C "by stage", 9 Dec 2026), apart from the main page's
 * `ParliamentBills` read so that neither one's fields reach the other's answers.
 *
 * - `ParliamentBillsList`: a page of rows, each with its stage (`status`) and who initiated it (`initiativeKind`),
 *   both served since the server's PR 1 (live on dev and prod, 9 Dec 2026).
 * - `ParliamentBillStatusCounts`: the exact number of bills in each stage under the list's filter (a status inside
 *   the filter is ignored on purpose, so the tiles size every stage). One grouped statement, no 10,000 cap.
 */

/** A bill's stage, from the data side's lifecycle projection: the value the status filter matches and the counts group by. */
export const BILL_STATUSES = ['in_progress', 'promulgated', 'rejected', 'withdrawn', 'lapsed', 'unknown'] as const
export type BillStatus = (typeof BILL_STATUSES)[number]

/** Who initiated the bill, as OUR classification (the data side's `bill_initiative_kind` projection). */
export const BILL_INITIATIVE_KINDS = ['government', 'parliamentary', 'unknown'] as const
export type BillInitiativeKind = (typeof BILL_INITIATIVE_KINDS)[number]

export const PARLIAMENT_BILLS_LIST_QUERY = /* GraphQL */ `
  query ParliamentBillsList($filter: ParliamentBillsFilter, $sort: ParliamentBillSort, $page: Int, $pageSize: Int) {
    parliamentBills(filter: $filter, sort: $sort, page: $page, pageSize: $pageSize) {
      total
      totalEstimated
      bills {
        billKey
        plxNumber
        plxYear
        senateNumber
        senateYear
        title
        finalLawNumber
        finalLawYear
        statusText
        billType
        lastEventDate
        lastEventDescription
        objectOfRegulation
        initiatorType
        status
        initiativeKind
        initiativeKindMethod
      }
    }
  }
`

export const PARLIAMENT_BILL_STATUS_COUNTS_QUERY = /* GraphQL */ `
  query ParliamentBillStatusCounts($filter: ParliamentBillsFilter) {
    parliamentBillStatusCounts(filter: $filter) {
      total
      inProgress
      promulgated
      rejected
      withdrawn
      lapsed
      unknown
    }
  }
`

// An open string on the server: a value this client does not know reads as `unknown`, never as a stage it is not.
const statusSchema = z.string().transform((value): BillStatus => (BILL_STATUSES as readonly string[]).includes(value) ? (value as BillStatus) : 'unknown')
const initiativeKindSchema = z
  .string()
  .nullable()
  .transform((value): BillInitiativeKind => (value === 'government' || value === 'parliamentary' ? value : 'unknown'))

export const rawBillsListRowSchema = rawBillSummarySchema.extend({
  status: statusSchema,
  initiativeKind: initiativeKindSchema,
  initiativeKindMethod: z.string().nullable(),
})
export type RawBillsListRow = z.input<typeof rawBillsListRowSchema>

export const parliamentBillsListResponseSchema = z.object({
  parliamentBills: z.object({
    total: z.number(),
    totalEstimated: z.boolean(),
    bills: z.array(rawBillsListRowSchema),
  }),
})

export const parliamentBillStatusCountsResponseSchema = z.object({
  // Nullable on the server: `null` is "not served", which the tiles say as a dash, never as zero.
  parliamentBillStatusCounts: z
    .object({
      total: z.number(),
      inProgress: z.number(),
      promulgated: z.number(),
      rejected: z.number(),
      withdrawn: z.number(),
      lapsed: z.number(),
      unknown: z.number(),
    })
    .nullable(),
})
