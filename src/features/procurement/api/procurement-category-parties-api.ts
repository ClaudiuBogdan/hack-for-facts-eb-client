import { graphqlQuery } from '@/lib/graphql/graphql-client'
import { linkedSupplierCode, supplierRowName } from '../lib/buyer-links'
import type { CategoryParty, ProfileCategories } from '../lib/category-parties'
import type { ProfileSide } from '../lib/notice-groups'
import type { ProfilePeriod } from '../lib/profile-period'
import {
  categoryPartiesResponseSchema,
  PROCUREMENT_PROFILE_CATEGORIES_QUERY,
  procurementCategoryPartiesQuery,
  profileCategoriesResponseSchema,
  type RawBreakdown,
  type RawPartyBucket,
} from './graphql/procurement-profile-queries'
import { ownScope, scopeOfPeriod } from './procurement-profile-awards-api'

const CATEGORIES = 8
const PARTIES = 3

/** No block is no answer, as an abstained one: unknown, never „none". */
const answered = (blocks: RawBreakdown | undefined) => blocks?.[0] !== undefined && blocks[0].meta.answerability !== 'abstained'

const topOf = (blocks: RawBreakdown | undefined): readonly RawPartyBucket[] =>
  (blocks?.[0]?.buckets ?? []).filter((bucket): bucket is RawPartyBucket => bucket.key !== null && bucket.kind === 'top' && Number(bucket.valueAwardedSum) > 0)

/** What the API's `other` bucket holds, the divisions past the listed ones: null when it holds no money. */
function otherOf(blocks: RawBreakdown | undefined): ProfileCategories['other'] {
  const other = blocks?.[0]?.buckets.find((bucket) => bucket.kind === 'other')
  const value = Number(other?.valueAwardedSum ?? 0)
  return other && value > 0 ? { value, count: Number(other.withValueCount) } : null
}

function supplierParty(bucket: RawPartyBucket): CategoryParty {
  const named = { key: bucket.key, displayKind: bucket.displayKind ?? null, displayName: bucket.displayName ?? null }
  return { key: bucket.key, name: supplierRowName('direct', named), code: linkedSupplierCode('direct', named), value: Number(bucket.valueAwardedSum) }
}

/**
 * The page's direct purchases by CPV division, and what the divisions past
 * the largest hold together; an institution's each with its three largest
 * suppliers, read once the divisions are known. A firm's stand
 * whole (`parties` null): the API has no answer yet for the institutions of
 * one category. Null when the analysis gives no divisions now: not the same
 * as none.
 */
export async function fetchCategoryParties(side: ProfileSide, cui: string, period: ProfilePeriod, signal?: AbortSignal): Promise<ProfileCategories | null> {
  const scope = { grain: 'direct_acquisition', ...ownScope(side, cui), ...scopeOfPeriod(period) }
  const first = profileCategoriesResponseSchema.parse(
    await graphqlQuery<unknown>(PROCUREMENT_PROFILE_CATEGORIES_QUERY, { scope, top: CATEGORIES }, { operationName: 'ProcurementProfileCategories', signal }),
  )
  if (!answered(first.divisions)) return null
  const divisions = topOf(first.divisions)
  const parties =
    side === 'institution' && divisions.length > 0
      ? categoryPartiesResponseSchema.parse(
          await graphqlQuery<unknown>(
            procurementCategoryPartiesQuery(divisions.length),
            { ...Object.fromEntries(divisions.map((bucket, index) => [`s${index}`, { ...scope, cpvDivision: bucket.key }])), top: PARTIES },
            { operationName: 'ProcurementCategoryParties', signal },
          ),
        )
      : {}
  const rows = divisions.map((bucket, index) => {
    const label = first.names.find((entry) => entry.divisionCode === bucket.key)
    const own = parties[`s${index}`]
    return {
      division: bucket.key,
      name: { ro: label?.labelRo ?? null, en: label?.labelEn ?? bucket.key },
      value: Number(bucket.valueAwardedSum),
      count: Number(bucket.withValueCount),
      parties: answered(own) ? topOf(own).map(supplierParty) : null,
    }
  })
  return { rows, other: otherOf(first.divisions) }
}
