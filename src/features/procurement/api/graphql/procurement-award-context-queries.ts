import { z } from 'zod'

/** What stands around one contract award, read beside it: each a first page or an aggregate, open to every reader. */

/**
 * The institution's year twice: the analysis answers one population
 * (contracts and orders, or framework agreements) with its total; the
 * institution's own list alone says how many offers each contract drew.
 */
export const PROCUREMENT_AWARD_YEAR_QUERY = /* GraphQL */ `
  query ProcurementAwardYear($cui: String!, $from: Date, $to: Date, $scope: ProcurementAnalysisScopeInput!, $size: Int) {
    marks: procurementRecords(scope: $scope, sort: value_desc, pageSize: $size) {
      total
      items {
        id
        date
        title
        valueRon
      }
      meta {
        disclosureKey
      }
    }
    offers: procurementContractAwards(buyerFiscalCode: $cui, from: $from, to: $to, sort: amountDesc, pageSize: $size) {
      disclosureKey
      total
      items {
        contractKind
        offersReceived
      }
    }
  }
`

/** The largest contracts of a kind of purchase in the country, and the kind's official name. */
export const PROCUREMENT_AWARD_CATEGORY_QUERY = /* GraphQL */ `
  query ProcurementAwardCategory($scope: ProcurementAnalysisScopeInput!, $codes: [String!]!, $size: Int) {
    records: procurementRecords(scope: $scope, sort: value_desc, pageSize: $size) {
      total
      items {
        id
        valueRon
      }
      meta {
        disclosureKey
      }
    }
    names: procurementCpvCodes(codes: $codes) {
      cpvCode
      labelRo
      labelEn
    }
  }
`

/** One firm's records with the institution, by year: every contract, the framework agreements among them, the purchases that count and their lei. */
export const AWARD_PAIR_SERIES = [
  { alias: 'all', scope: 'contracts', measure: 'recordCount' },
  { alias: 'frameworks', scope: 'frameworks', measure: 'recordCount' },
  // Not `recordCount`: that holds refused and expired offers too, and the lei do not.
  { alias: 'direct', scope: 'direct', measure: 'withValueCount' },
  { alias: 'directLei', scope: 'direct', measure: 'valueAwardedSum' },
] as const

export type AwardPairScope = (typeof AWARD_PAIR_SERIES)[number]['scope']
export const AWARD_PAIR_SCOPES = ['contracts', 'frameworks', 'direct'] as const satisfies readonly AwardPairScope[]

/** The same four series for each firm, under its position: `all0`, `frameworks0`, … */
export function procurementAwardPairsQuery(firms: number): string {
  const positions = Array.from({ length: firms }, (_, index) => index)
  const variables = positions.flatMap((index) => AWARD_PAIR_SCOPES.map((scope) => `$${scope}${index}: ProcurementAnalysisScopeInput!`))
  const series = positions.flatMap((index) =>
    AWARD_PAIR_SERIES.map(
      ({ alias, scope, measure }) =>
        `${alias}${index}: procurementSeries(scope: $${scope}${index}, bucket: year, measure: ${measure}) { points { bucket value } meta { answerability disclosureKey } }`,
    ),
  )
  return `query ProcurementAwardPairs(${variables.join(', ')}) {\n  ${series.join('\n  ')}\n}`
}

export const awardYearResponseSchema = z.object({
  marks: z.object({
    /** Null when the analysis abstains: the records are then unknown, not none. */
    total: z.string().nullable(),
    items: z.array(z.object({ id: z.string(), date: z.string().nullable(), title: z.string().nullable(), valueRon: z.string().nullable() })),
  }),
  offers: z.object({ total: z.number(), items: z.array(z.object({ contractKind: z.string().nullable(), offersReceived: z.number().nullable() })) }),
})

export const awardCategoryResponseSchema = z.object({
  records: z.object({ total: z.string().nullable(), items: z.array(z.object({ id: z.string(), valueRon: z.string().nullable() })) }),
  names: z.array(z.object({ cpvCode: z.string(), labelRo: z.string().nullable(), labelEn: z.string().nullable() })),
})

export const awardPairsResponseSchema = z.record(
  z.string(),
  z.array(z.object({ points: z.array(z.object({ bucket: z.string(), value: z.string().nullable() })), meta: z.object({ answerability: z.string() }) })),
)
