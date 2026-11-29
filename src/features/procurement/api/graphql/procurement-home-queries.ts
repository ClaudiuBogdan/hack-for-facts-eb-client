/**
 * GraphQL documents + raw-response Zod schemas for the procurement front door
 * (`/procurement`). The analysis reads are multi-root on purpose: the whole
 * national picture is one request (~0.8 s on the dev API), the category tree
 * another; party names follow in the feature's bounded name lookup.
 */
import { z } from 'zod'
import { CPV_DRILL } from '../../lib/home-categories'

/** Decimal strings from the API, as numbers; null stays null (unknown, never 0). */
const decimal = z
  .string()
  .nullable()
  .transform((value) => (value === null ? null : Number(value)))

export const homeStatsBlockSchema = z.object({
  recordCount: decimal,
  withValueCount: decimal,
  valueAwardedSum: decimal,
})

export const homeBucketSchema = z.object({
  key: z.string().nullable(),
  kind: z.string(),
  /** D6 on a supplier bucket: `company` names it; anything else does not. */
  displayKind: z.string().nullable().optional(),
  /** DA-009 (PROC-B51G): a company supplier bucket's gated name — the only name shown for one. */
  displayName: z.string().nullable().optional(),
  recordCount: decimal,
  valueSum: decimal,
  shareOfScope: decimal,
})

export const homeBreakdownBlockSchema = z.object({
  rankedBy: z.string().nullable(),
  buckets: z.array(homeBucketSchema).nullable(),
  valueWithheldAssociationSum: decimal.optional(),
})

export const homeSeriesBlockSchema = z.object({
  points: z.array(z.object({ bucket: z.string(), value: decimal })).nullable(),
})

// Every block names the D6 state it was served under (`meta.disclosureKey`): the transport refuses an older one.
const STATS = 'recordCount withValueCount valueAwardedSum meta { disclosureKey }'
const BREAKDOWN = 'rankedBy buckets { key kind displayKind displayName recordCount valueSum shareOfScope } valueWithheldAssociationSum meta { disclosureKey }'
const SERIES = 'points { bucket value } meta { disclosureKey }'

// ───────────────────────────────────────────────── the national picture ──

export const PROCUREMENT_HOME_NATIONAL_QUERY = /* GraphQL */ `
  query ProcurementHomeNational(
    $awards: ProcurementAnalysisScopeInput!
    $frameworks: ProcurementAnalysisScopeInput!
    $direct: ProcurementAnalysisScopeInput!
    $directYears: ProcurementAnalysisScopeInput!
    $awardsMonths: ProcurementAnalysisScopeInput!
    $directMonths: ProcurementAnalysisScopeInput!
    $withDirectSuppliers: Boolean!
  ) {
    awards: procurementStats(scope: $awards) { blocks { ${STATS} } }
    frameworks: procurementStats(scope: $frameworks) { blocks { ${STATS} } }
    direct: procurementStats(scope: $direct) { blocks { ${STATS} } }
    awardsBuyerCount: procurementSeries(scope: $awards, bucket: year, measure: distinctAuthorities) { ${SERIES} }
    directBuyerCount: procurementSeries(scope: $direct, bucket: year, measure: distinctAuthorities) { ${SERIES} }
    awardsSellerCount: procurementSeries(scope: $awards, bucket: year, measure: distinctSuppliers) { ${SERIES} }
    directSellerCount: procurementSeries(scope: $direct, bucket: year, measure: distinctSuppliers) @include(if: $withDirectSuppliers) { ${SERIES} }
    directYearValue: procurementSeries(scope: $directYears, bucket: year, measure: valueAwardedSum) { ${SERIES} }
    directYearCount: procurementSeries(scope: $directYears, bucket: year, measure: recordCount) { ${SERIES} }
    awardsMonthCount: procurementSeries(scope: $awardsMonths, bucket: month, measure: recordCount) { ${SERIES} }
    directMonthCount: procurementSeries(scope: $directMonths, bucket: month, measure: recordCount) { ${SERIES} }
    directMonthValue: procurementSeries(scope: $directMonths, bucket: month, measure: valueAwardedSum) { ${SERIES} }
    awardsBuyers: procurementBreakdown(scope: $awards, dimension: authority, topN: 10, rankBy: count) { ${BREAKDOWN} }
    directBuyers: procurementBreakdown(scope: $direct, dimension: authority, topN: 10, rankBy: value) { ${BREAKDOWN} }
    directSellers: procurementBreakdown(scope: $direct, dimension: supplier, topN: 10, rankBy: value) @include(if: $withDirectSuppliers) { ${BREAKDOWN} }
    procedures: procurementBreakdown(scope: $awards, dimension: procedureType, topN: 12, rankBy: count) { ${BREAKDOWN} }
    awardsCounties: procurementBreakdown(scope: $awards, dimension: buyerCounty, topN: 50, rankBy: count) { ${BREAKDOWN} }
    directCounties: procurementBreakdown(scope: $direct, dimension: buyerCounty, topN: 50, rankBy: value) { ${BREAKDOWN} }
  }
`

/**
 * The joint-venture share's totals (PROC-006): the awarded contract money of a scope and the part of it won jointly
 * (`joint_win`, listed only when there is some). Disclosures sit inside the total and may overlap: never added up.
 * A request of its own: the transport fails a whole request on any field's error, and a server without the field fails
 * it at validation; either leaves only the share unsaid, never the national figures.
 */
export const PROCUREMENT_HOME_JOINT_QUERY = /* GraphQL */ `
  query ProcurementHomeJoint($joint: [ProcurementTotalRequestInput!]!) {
    joint: procurementTotals(requests: $joint) { id totals { valueKind sumLei } disclosures { key valueKind valueLei } }
  }
`

export const homeJointTotalsSchema = z
  .array(
    z.object({
      id: z.string(),
      totals: z.array(z.object({ valueKind: z.string(), sumLei: decimal })),
      disclosures: z.array(z.object({ key: z.string(), valueKind: z.string(), valueLei: decimal })),
    }),
  )
  .nullable()

const statsResult = z.object({ blocks: z.array(homeStatsBlockSchema) })
const series = z.array(homeSeriesBlockSchema)
const breakdown = z.array(homeBreakdownBlockSchema)

export const procurementHomeNationalResponseSchema = z.object({
  awards: statsResult,
  frameworks: statsResult,
  direct: statsResult,
  awardsBuyerCount: series,
  directBuyerCount: series,
  awardsSellerCount: series,
  /** Not read while D6 is enforced and the release is off: the API refuses direct purchases' supplier figures. */
  directSellerCount: series.optional(),
  directYearValue: series,
  directYearCount: series,
  awardsMonthCount: series,
  directMonthCount: series,
  directMonthValue: series,
  awardsBuyers: breakdown,
  directBuyers: breakdown,
  directSellers: breakdown.optional(),
  procedures: breakdown,
  awardsCounties: breakdown,
  directCounties: breakdown,
})
export type RawProcurementHomeNational = z.infer<typeof procurementHomeNationalResponseSchema>

export const procurementHomeJointResponseSchema = z.object({ joint: homeJointTotalsSchema })
export type RawHomeJointTotals = z.infer<typeof homeJointTotalsSchema>

// ────────────────────────────────────────────────── the category tree ──

/** Every refinement for both populations. */
export function procurementHomeCategoriesQuery(): string {
  const declarations: string[] = []
  const fields: string[] = []
  for (const grain of ['awards', 'direct'] as const) {
    declarations.push(`$${grain}Divisions: ProcurementAnalysisScopeInput!`)
    fields.push(`${grain}Divisions: procurementBreakdown(scope: $${grain}Divisions, dimension: cpvDivision, topN: 60, rankBy: value) { ${BREAKDOWN} }`)
    for (const drill of CPV_DRILL) {
      const alias = `${grain}_${drill.key}`
      declarations.push(`$${alias}: ProcurementAnalysisScopeInput!`)
      fields.push(`${alias}: procurementBreakdown(scope: $${alias}, dimension: ${drill.dimension}, topN: 60, rankBy: value) { ${BREAKDOWN} }`)
    }
  }
  return `query ProcurementHomeCategories(${declarations.join(', ')}) {\n  ${fields.join('\n  ')}\n}`
}

export const procurementHomeCategoriesResponseSchema = z.record(z.string(), breakdown)

// ───────────────────────────────────────────────── records, one per row ──

const party = z.object({ cui: z.string().nullable(), name: z.string().nullable(), displayName: z.string().nullable() })
const resolvedValue = z.object({ valueAccepted: z.boolean(), valueRonComparable: z.string().nullable() })

export const homeContractItemSchema = z.object({
  id: z.string(),
  contractNo: z.string().nullable(),
  contractDate: z.string().nullable(),
  title: z.string().nullable(),
  cpvCode: z.string().nullable(),
  authority: party,
  supplier: party,
  value: resolvedValue,
})

const PARTY = 'cui name displayName'
const VALUE = 'valueAccepted valueRonComparable'

export const PROCUREMENT_HOME_CONTRACTS_QUERY = /* GraphQL */ `
  query ProcurementHomeContracts($filter: ProcurementContractsFilter, $page: Int, $rows: Int) {
    procurementContracts(filter: $filter, sort: value_desc, page: $page, pageSize: $rows) {
      items { id contractNo contractDate title cpvCode authority { ${PARTY} } supplier { ${PARTY} } value { ${VALUE} } }
    }
  }
`

export const procurementHomeContractsResponseSchema = z.object({
  procurementContracts: z.object({ items: z.array(homeContractItemSchema) }),
})
