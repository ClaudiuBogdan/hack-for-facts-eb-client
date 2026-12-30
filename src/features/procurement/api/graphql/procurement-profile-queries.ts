import { z } from 'zod'
import { CA_ROW_FIELDS, CA_WINDOW_FIELDS, caBuyerSchema, caRowSchema, caWindowSchema } from './procurement-contract-award-queries'

/** What an institution's page and a firm's page read alike past their own profile. */

/** The API's field for each side's own awards, and the argument it takes the page's code by. */
const AWARDS_OF = {
  institution: { field: 'procurementContractAwards', argument: 'buyerFiscalCode', buyer: '' },
  // A firm's list names the institution on each row; an institution's own list does not.
  firm: { field: 'procurementContractAwardsByWinner', argument: 'winnerFiscalCode', buyer: ' buyer { fiscalCode displayKind name nameSource }' },
} as const

/** A page of the period's awards with the notice of each. */
export function procurementProfileAwardsQuery(side: keyof typeof AWARDS_OF): string {
  const { field, argument, buyer } = AWARDS_OF[side]
  return /* GraphQL */ `
  query ProcurementProfileAwards($cui: String!, $from: Date, $to: Date, $sort: ProcurementCaListSort, $size: Int) {
    list: ${field}(${argument}: $cui, from: $from, to: $to, sort: $sort, pageSize: $size) { disclosureKey window { ${CA_WINDOW_FIELDS} } total items { ${CA_ROW_FIELDS} noticeNo${buyer} } }
  }
`
}

/** The period's largest contracts and orders, which the analysis lists apart from the framework agreements. No party is asked for. */
export const PROCUREMENT_PROFILE_MARKS_QUERY = /* GraphQL */ `
  query ProcurementProfileMarks($scope: ProcurementAnalysisScopeInput!, $size: Int) {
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
  }
`

export const profileAwardsResponseSchema = z.object({
  list: z.object({
    disclosureKey: z.string(),
    window: caWindowSchema,
    total: z.number(),
    items: z.array(caRowSchema.extend({ noticeNo: z.string().nullable(), buyer: caBuyerSchema.nullish() })),
  }),
})

export const profileMarksResponseSchema = z.object({
  marks: z.object({
    /** Null when the analysis abstains: the records are then unknown, not none. */
    total: z.string().nullable(),
    items: z.array(z.object({ id: z.string(), date: z.string().nullable(), title: z.string().nullable(), valueRon: z.string().nullable() })),
  }),
})

// The purchases that count, never every record: a bucket's lei hold no others.
const BUCKET_FIELDS = 'buckets { key kind displayKind displayName withValueCount valueAwardedSum } meta { answerability disclosureKey }'

/** The page's direct purchases by CPV division, the largest first, with the divisions' official names. */
export const PROCUREMENT_PROFILE_CATEGORIES_QUERY = /* GraphQL */ `
  query ProcurementProfileCategories($scope: ProcurementAnalysisScopeInput!, $top: Int) {
    divisions: procurementBreakdown(scope: $scope, dimension: cpvDivision, topN: $top, rankBy: value) { ${BUCKET_FIELDS} }
    names: procurementCpvDivisions { divisionCode labelRo labelEn }
  }
`

/** Each division's first suppliers, under its position (`s0`, `s1`, …): one scope each. */
export function procurementCategoryPartiesQuery(divisions: number): string {
  const positions = Array.from({ length: divisions }, (_, index) => index)
  return `query ProcurementCategoryParties(${positions.map((index) => `$s${index}: ProcurementAnalysisScopeInput!`).join(', ')}, $top: Int) {\n  ${positions
    .map((index) => `s${index}: procurementBreakdown(scope: $s${index}, dimension: supplier, topN: $top, rankBy: value) { ${BUCKET_FIELDS} }`)
    .join('\n  ')}\n}`
}

const bucketSchema = z.object({
  key: z.string().nullable(),
  kind: z.string(),
  displayKind: z.string().nullish(),
  displayName: z.string().nullish(),
  withValueCount: z.string(),
  valueAwardedSum: z.string().nullable(),
})

const breakdownSchema = z.array(z.object({ buckets: z.array(bucketSchema), meta: z.object({ answerability: z.string() }) }))
export type RawBreakdown = z.infer<typeof breakdownSchema>
export type RawPartyBucket = z.infer<typeof bucketSchema> & { readonly key: string }

export const profileCategoriesResponseSchema = z.object({
  divisions: breakdownSchema,
  names: z.array(z.object({ divisionCode: z.string(), labelRo: z.string().nullable(), labelEn: z.string() })),
})
export const categoryPartiesResponseSchema = z.record(z.string(), breakdownSchema)
