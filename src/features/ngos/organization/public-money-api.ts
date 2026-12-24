import { z } from 'zod'
import { graphqlQuery } from '@/lib/graphql/graphql-client'
import { newestKey } from '@/lib/disclosure-key'
import { PNRR_TITLE_FIELDS } from '@/features/pnrr/lib/withheld-title'

/**
 * The public records the platform serves by an NGO's CUI, beside its own
 * profile (checked against the dev API on 2 December 2026):
 *
 * - **PNRR projects** (MIPE, `pnrrProjects` by `beneficiaryCui`): the active
 *   release serves projects; the organisation rollup (`pnrrEntityProfile`) and
 *   ORDS payments are withheld from it, so no payment is read here.
 * - **SEAP as a supplier**: the company profile's read
 *   (`fetchCompanyProcurement`), reused as it is, D6 included.
 * - **SEAP as a buyer** (direct purchases, release 1): `procurementDaTotals`
 *   by `buyerFiscalCode`, grouped by year: its overall count and counted
 *   value and the years they span — no supplier is named.
 *
 * Each read stands alone and is optional: a failure is said where its block
 * would be, never as „none".
 */

/** How many projects the band lists; the PNRR page has the rest. */
export const NGO_PNRR_SHOWN = 3

const money = z
  .string()
  .nullable()
  .transform((value) => {
    if (value === null) return null
    const number = Number(value)
    return Number.isFinite(number) ? number : null
  })

const pnrrProjectSchema = z.object({
  projectKey: z.string(),
  contractTitle: z.string().nullable(),
  contractTitleWithheld: z.string().nullish(),
  componentCode: z.string().nullable(),
  status: z.string().nullable(),
  startDate: z.string().nullable(),
  endDate: z.string().nullable(),
  euContributionRon: money,
})
export type NgoPnrrProject = z.infer<typeof pnrrProjectSchema>

export interface NgoPnrrRead {
  /** The projects MIPE lists with this CUI as beneficiary, as the API counts them. */
  readonly total: number
  readonly projects: readonly NgoPnrrProject[]
}

export const NGO_PNRR_PROJECTS_QUERY = `query NgoPnrrProjects($filter: PnrrProjectsFilter!, $first: Int!) {
  facets: pnrrProjectFacets(filter: $filter) { totalCount }
  projects: pnrrProjects(filter: $filter, first: $first) {
    edges { node { projectKey ${PNRR_TITLE_FIELDS} componentCode status startDate endDate euContributionRon } }
  }
}`

const pnrrResponseSchema = z.object({
  facets: z.object({ totalCount: z.number().int().nonnegative() }),
  projects: z.object({ edges: z.array(z.object({ node: pnrrProjectSchema })) }),
})

export async function fetchNgoPnrrProjects(cui: string, signal?: AbortSignal): Promise<NgoPnrrRead> {
  const data = await graphqlQuery<unknown>(
    NGO_PNRR_PROJECTS_QUERY,
    { filter: { beneficiaryCui: { eq: cui } }, first: NGO_PNRR_SHOWN },
    { operationName: 'NgoPnrrProjects', auth: 'none', signal },
  )
  const parsed = pnrrResponseSchema.parse(data)
  return { total: parsed.facets.totalCount, projects: parsed.projects.edges.map((edge) => edge.node) }
}

export interface NgoBuyerDirectRead {
  /** Direct purchases the release lists with this CUI as buyer. */
  readonly purchases: number
  /** The counted value, as the API sums it (RON excluding VAT); null where it serves none. */
  readonly countedValue: number | null
  /** How many purchases the value counts. */
  readonly counted: number
  readonly dataAsOf: string
  /** The first and last finalization years the API groups the purchases by; null with none. */
  readonly years: readonly [number, number] | null
}

export const NGO_BUYER_DIRECT_QUERY = `query NgoBuyerDirect($filter: ProcurementDaPurchaseFilter) {
  procurementDaTotals(filter: $filter, groupBy: year, pageSize: 50) { overall { countedValue countedCount purchaseCount } groups { key } dataAsOf meta { disclosureKey } }
}`

const count = z.union([z.string(), z.number()]).transform((value) => {
  const number = Number(value)
  return Number.isFinite(number) ? Math.round(number) : 0
})

const buyerResponseSchema = z.object({
  procurementDaTotals: z.object({
    overall: z.object({ countedValue: money, countedCount: count, purchaseCount: count }),
    groups: z.array(z.object({ key: z.string().nullable() })),
    dataAsOf: z.string(),
    // D6: the publication the answer was served under; the transport refuses one older than a publication already seen.
    meta: z.object({ disclosureKey: z.string().nullable() }).nullable().optional(),
  }),
})

export async function fetchNgoBuyerDirect(cui: string, signal?: AbortSignal): Promise<NgoBuyerDirectRead> {
  const seen = newestKey()
  const data = await graphqlQuery<unknown>(
    NGO_BUYER_DIRECT_QUERY,
    { filter: { buyerFiscalCode: cui } },
    // D6: no publication seen yet, nothing to guard; otherwise not sent once a newer one is seen.
    { operationName: 'NgoBuyerDirect', auth: 'none', signal, ...(seen !== null ? { disclosureSeen: seen } : {}) },
  )
  const { overall, groups, dataAsOf } = buyerResponseSchema.parse(data).procurementDaTotals
  const years = groups.map((group) => Number(group.key)).filter((year) => Number.isInteger(year) && year > 1900)
  return {
    purchases: overall.purchaseCount,
    countedValue: overall.countedValue,
    counted: overall.countedCount,
    dataAsOf,
    years: years.length > 0 ? [Math.min(...years), Math.max(...years)] : null,
  }
}
