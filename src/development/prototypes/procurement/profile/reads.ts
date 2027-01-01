import { useQuery } from '@tanstack/react-query'
import { z } from 'zod'
import { linkedSupplierCode, supplierRowName } from '@/features/procurement/lib/buyer-links'
import { DA_QUERY_CACHE } from '@/features/procurement/lib/disclosure-cache'
import type { ProfilePeriod } from '@/features/procurement/lib/profile-period'
import { graphqlQuery } from '@/lib/graphql/graphql-client'
import { AWARD_BUYER_FIELDS, AWARD_ROW_FIELDS, awardRowOf, awardRowSchema, MARK_FIELDS, marksOf, marksSchema, type AwardRow, type Marks } from '../shared/award-rows'

/** What the two profile pages read past their own profile: a page of awards with their notices, and each category's first parties. */

/** Whose page it is: an institution's, whose other side are firms, or a firm's, whose other side are institutions. */
export type ProfileSide = 'institution' | 'firm'

const PAGE = 50
export type AwardOrder = 'awardDayDesc' | 'amountDesc'

const ownScope = (side: ProfileSide, cui: string) => (side === 'institution' ? { authorityCui: cui } : { supplierCui: cui })

/** The analysis's words for a period: a whole year, or its months. */
const monthsOf = (period: ProfilePeriod) => (period.through ? { from: period.from, to: period.through } : { year: period.year })

const awardsQuery = (side: ProfileSide) => {
  const [field, argument, fields] = side === 'institution' ? ['procurementContractAwards', 'buyerFiscalCode', AWARD_ROW_FIELDS] : ['procurementContractAwardsByWinner', 'winnerFiscalCode', `${AWARD_ROW_FIELDS} ${AWARD_BUYER_FIELDS}`]
  return /* GraphQL */ `
  query PrototypeProfileAwards($cui: String!, $from: Date, $to: Date, $sort: ProcurementCaListSort, $size: Int, $scope: ProcurementAnalysisScopeInput!) {
    list: ${field}(${argument}: $cui, from: $from, to: $to, sort: $sort, pageSize: $size) { total items { ${fields} } }
    marks: procurementRecords(scope: $scope, sort: value_desc, pageSize: $size) { ${MARK_FIELDS} }
  }
`
}

export interface ProfileAwards {
  /** Every record of the period, framework agreements included; `rows` are the first 50 in the order asked. */
  readonly total: number
  readonly rows: readonly AwardRow[]
  /** The period's largest contracts and orders, up to 50, with how many there are; null when the analysis abstains. */
  readonly marks: Marks | null
}

export function useProfileAwards({ side, cui, period, window, order, enabled = true }: { readonly side: ProfileSide; readonly cui: string; readonly period: ProfilePeriod; readonly window: { readonly from: string; readonly to: string }; readonly order: AwardOrder; readonly enabled?: boolean }) {
  return useQuery({
    queryKey: ['prototype', 'profile', 'awards', side, cui, window.from, window.to, order],
    enabled,
    ...DA_QUERY_CACHE,
    queryFn: async ({ signal }): Promise<ProfileAwards> => {
      const raw = z
        .object({ list: z.object({ total: z.number(), items: z.array(awardRowSchema) }), marks: marksSchema })
        .parse(await graphqlQuery(awardsQuery(side), { cui, ...window, sort: order, size: PAGE, scope: { grain: 'contract', ...ownScope(side, cui), ...monthsOf(period) } }, { operationName: 'PrototypeProfileAwards', signal }))
      return { total: raw.list.total, rows: raw.list.items.map(awardRowOf), marks: marksOf(raw.marks) }
    },
  })
}

/** One party's part of a category; `code` only where its own page may be linked (D6). */
export interface CategoryParty {
  readonly key: string
  readonly name: string
  readonly code: string | null
  readonly value: number
}

export interface CategoryParties {
  readonly division: string
  readonly name: { readonly ro: string | null; readonly en: string }
  readonly value: number
  /** The purchases that count: the ones the value holds. */
  readonly count: number
  /** The first parties by value; what is left of `value` is everyone else's. Null when the analysis abstains: the category is then drawn whole. */
  readonly parties: readonly CategoryParty[] | null
}

const CATEGORIES = 8
const PARTIES = 3
// Each block says the publication it was served under: the transport refuses an older one (D6).
const BUCKETS = 'buckets { key kind displayKind displayName withValueCount valueAwardedSum } meta { answerability disclosureKey }'
const bucketsSchema = z.array(z.object({ buckets: z.array(z.object({ key: z.string().nullable(), kind: z.string(), displayKind: z.string().nullish(), displayName: z.string().nullish(), withValueCount: z.string(), valueAwardedSum: z.string().nullable() })), meta: z.object({ answerability: z.string() }) }))
type Bucket = z.infer<typeof bucketsSchema>[number]['buckets'][number]

const answers = (blocks: z.infer<typeof bucketsSchema> | undefined) => blocks?.[0] !== undefined && blocks[0].meta.answerability !== 'abstained'

const topOf = (blocks: z.infer<typeof bucketsSchema> | undefined) => (blocks?.[0]?.buckets ?? []).filter((bucket): bucket is Bucket & { readonly key: string } => bucket.key !== null && bucket.kind === 'top' && Number(bucket.valueAwardedSum) > 0)

/**
 * The direct purchases of a page by CPV division; an institution's each with its three largest suppliers. A firm's stand
 * whole: the API has no answer yet for the institutions of one category.
 */
export function useCategoryParties({ side, cui, period, enabled }: { readonly side: ProfileSide; readonly cui: string; readonly period: ProfilePeriod; readonly enabled: boolean }) {
  return useQuery({
    queryKey: ['prototype', 'profile', 'category-parties', side, cui, period.from, period.through ?? period.year],
    enabled,
    ...DA_QUERY_CACHE,
    queryFn: async ({ signal }): Promise<readonly CategoryParties[]> => {
      const scope = { grain: 'direct_acquisition', ...ownScope(side, cui), ...monthsOf(period) }
      const first = z.object({ divisions: bucketsSchema, names: z.array(z.object({ divisionCode: z.string(), labelRo: z.string().nullable(), labelEn: z.string() })) }).parse(
        await graphqlQuery(
          `query PrototypeCategories($scope: ProcurementAnalysisScopeInput!, $top: Int) { divisions: procurementBreakdown(scope: $scope, dimension: cpvDivision, topN: $top, rankBy: value) { ${BUCKETS} } names: procurementCpvDivisions { divisionCode labelRo labelEn } }`,
          { scope, top: CATEGORIES },
          { operationName: 'PrototypeCategories', signal },
        ),
      )
      const divisions = topOf(first.divisions)
      if (divisions.length === 0) return []
      const query = `query PrototypeCategoryParties(${divisions.map((_, i) => `$s${i}: ProcurementAnalysisScopeInput!`).join(', ')}) { ${divisions.map((_, i) => `s${i}: procurementBreakdown(scope: $s${i}, dimension: supplier, topN: ${PARTIES}, rankBy: value) { ${BUCKETS} }`).join(' ')} }`
      const parties =
        side === 'institution'
          ? z.record(z.string(), bucketsSchema).parse(await graphqlQuery(query, Object.fromEntries(divisions.map((bucket, i) => [`s${i}`, { ...scope, cpvDivision: bucket.key }])), { operationName: 'PrototypeCategoryParties', signal }))
          : {}
      const tops = divisions.map((_, i) => (answers(parties[`s${i}`]) ? topOf(parties[`s${i}`]) : null))
      const partyOf = (bucket: Bucket & { readonly key: string }): CategoryParty => {
        const named = { key: bucket.key, displayKind: bucket.displayKind ?? null, displayName: bucket.displayName ?? null }
        return { key: bucket.key, name: supplierRowName('direct', named), code: linkedSupplierCode('direct', named), value: Number(bucket.valueAwardedSum) }
      }
      return divisions.map((bucket, i) => {
        const label = first.names.find((entry) => entry.divisionCode === bucket.key)
        return { division: bucket.key, name: { ro: label?.labelRo ?? null, en: label?.labelEn ?? bucket.key }, value: Number(bucket.valueAwardedSum), count: Number(bucket.withValueCount), parties: tops[i]?.map(partyOf) ?? null }
      })
    },
  })
}
