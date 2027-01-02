/**
 * Map raw procurement GraphQL shapes onto the UI's Zod types
 * (`@/schemas/procurement`).
 *
 * Honesty principle (same as parliament-mappers): a mapped field is either
 * taken from the server, derived deterministically, or defaulted to a
 * clearly-empty value (`null` / `[]` / `'unknown'`) — we never fabricate data
 * that would mislead. Unknown enum tokens normalize to their explicit
 * "unknown" representation instead of guessing; malformed identifiers or
 * source systems fail loud at the Zod boundary rather than becoming a wrong
 * record.
 */
import { caReservedSupplierBucket, daSupplierBucketName, isLinkedSupplierBucket, isNamedDaSupplier, isNaturalPersonKey, isShownSupplierBucket } from '../../lib/withheld-party'
import {
  categoryRowSchema,
  procurementSourceSystemSchema,
  procurementAnalysisGrainSchema,
  procurementAnswerMetaSchema,
  procurementStatsBlockSchema,
  procurementStatusSchema,
  topPartyRowSchema,
  type CategoryRow,
  type DirectAcquisitionRecord,
  type Party,
  type ProcurementGrainAnalytics,
  type ProcurementStatus,
  type TopPartyRow,
} from '@/schemas/procurement'
import type {
  RawProcurementAggregates,
  RawProcurementAnswerMeta,
  RawProcurementBreakdownBucket,
  RawProcurementCpvDivision,
  RawProcurementDirectAcquisition,
  RawProcurementParty,
} from './procurement-queries'
import { toElicitatieClientUrl } from '../../lib/elicitatie-client-url'

// ---------------------------------------------------------------------------
// Scalars
// ---------------------------------------------------------------------------

/**
 * Custody `api-pub` URLs from the API → public portal views for outbound links.
 * See `toElicitatieClientUrl` for the api→client mapping and why it is needed.
 */
function mapSourceUrl(raw: string | null): string | null {
  return toElicitatieClientUrl(raw)
}

const STATUS_TOKENS = new Set<string>(procurementStatusSchema.options)

/** Unknown status tokens normalize to the first-class `'unknown'` — never a guess. */
function mapStatus(raw: string): ProcurementStatus {
  return STATUS_TOKENS.has(raw)
    ? (raw as ProcurementStatus)
    : 'unknown'
}

export function mapParty(raw: RawProcurementParty | null): Party {
  return {
    cui: raw?.cui ?? null,
    name: raw?.name ?? null,
    displayName: raw?.displayName ?? null,
    displayKind: raw?.displayKind ?? null,
  }
}

/** D6, fail closed: a direct acquisition's supplier keeps its name and code only when the API serves it as a company. */
export function mapDaSupplier(raw: RawProcurementParty | null): Party {
  const party = mapParty(raw)
  return isNamedDaSupplier(party) ? party : { cui: null, name: null, displayName: null, displayKind: 'natural_person' }
}

// ---------------------------------------------------------------------------
// Grain records
// ---------------------------------------------------------------------------

export function mapDirectAcquisition(
  raw: RawProcurementDirectAcquisition,
): DirectAcquisitionRecord {
  return {
    id: raw.id,
    grain: 'direct_acquisition',
    uniqueCode: raw.uniqueCode,
    // A withheld title is never shown, whatever came with its marker.
    title: raw.titleWithheld ? null : raw.title,
    titleWithheld: raw.titleWithheld,
    cpvLabel: raw.cpvLabel,
    authority: mapParty(raw.authority),
    supplier: mapDaSupplier(raw.supplier),
    cpvCode: raw.cpvCode,
    cpvDivisionCode: raw.cpvDivisionCode,
    valueRon: raw.valueRon,
    estimatedValueRon: raw.estimatedValueRon,
    currency: raw.currency,
    value: raw.value,
    status: mapStatus(raw.status),
    // The DTO carries no stateId; absent, not derived.
    stateId: null,
    countyName: raw.countyName,
    publicationDate: raw.publicationDate,
    finalizationDate: raw.finalizationDate,
    sourceSystem: procurementSourceSystemSchema.parse(raw.sourceSystem),
    sourceUrl: mapSourceUrl(raw.sourceUrl),
    isCanonical: raw.isCanonical,
    dupGroupId: raw.dupGroupId,
  }
}

// ---------------------------------------------------------------------------
// Unified analysis
// ---------------------------------------------------------------------------

export function mapAnswerMeta(raw: RawProcurementAnswerMeta) {
  return procurementAnswerMetaSchema.parse(raw)
}

function requiredCount(value: string | null, context: string): string {
  if (value === null) throw new Error(`${context} is unexpectedly null`)
  return value
}

function subtractIntegerStrings(total: string, present: string): string {
  const result = BigInt(total) - BigInt(present)
  if (result < 0n) throw new Error('procurement withValueCount exceeds recordCount')
  return result.toString()
}

/** Exact decimal addition without converting money to IEEE-754 numbers. */
export function addDecimalStrings(
  left: string | null,
  right: string | null,
): string | null {
  if (left === null || right === null) return null
  const split = (value: string) => {
    const [integer = '0', fraction = ''] = value.split('.')
    return { integer, fraction }
  }
  const a = split(left)
  const b = split(right)
  const scale = Math.max(a.fraction.length, b.fraction.length)
  const scaled = (value: ReturnType<typeof split>) =>
    BigInt(`${value.integer}${value.fraction.padEnd(scale, '0')}`)
  const sum = (scaled(a) + scaled(b)).toString().padStart(scale + 1, '0')
  if (scale === 0) return sum
  return `${sum.slice(0, -scale)}.${sum.slice(-scale)}`
}

function blockForGrain<T extends { grain: string }>(
  blocks: readonly T[],
  grain: ProcurementGrainAnalytics['grain'],
  label: string,
): T {
  const block = blocks.find((entry) => entry.grain === grain)
  if (!block) throw new Error(`${label} is missing the ${grain} block`)
  return block
}

function optionalBlockForGrain<T extends { grain: string }>(
  blocks: readonly T[],
  grain: ProcurementGrainAnalytics['grain'],
): T | undefined {
  return blocks.find((entry) => entry.grain === grain)
}

export function mapStats(
  raw: RawProcurementAggregates['procurementStats']['blocks'][number],
) {
  return procurementStatsBlockSchema.parse({ ...raw, meta: mapAnswerMeta(raw.meta) })
}

export function mapPartyBucket(
  bucket: RawProcurementBreakdownBucket,
  grain: ProcurementGrainAnalytics['grain'],
  dimension: 'authority' | 'supplier',
  partyNames?: ReadonlyMap<string, string>,
): TopPartyRow {
  const flowCount = requiredCount(bucket.recordCount, `${dimension}.recordCount`)
  const amountPresentCount = requiredCount(
    bucket.withValueCount,
    `${dimension}.withValueCount`,
  )
  // D6, on both grains: a supplier the API withholds — a group, or one — has no CUI, no name and no link. A contract
  // award's reserved groups (`withheld`, `joint`) are rows of their own (owner, 28 November 2026).
  const supplierGrain = grain === 'direct_acquisition' ? 'direct' : 'contract'
  const naturalPersons = dimension === 'supplier' && isNaturalPersonKey(bucket.key)
  const reserved = dimension === 'supplier' && supplierGrain === 'contract' && bucket.kind === 'top' ? caReservedSupplierBucket(bucket) : null
  const unnamed = !naturalPersons && reserved === null && dimension === 'supplier' && bucket.kind === 'top' && !isShownSupplierBucket(supplierGrain, bucket)
  const withheld = naturalPersons || unnamed || reserved !== null
  // DA-009, and for contract awards too: a supplier is said as the API serves it on its bucket alone, never by the spine.
  const daCompany = !withheld && dimension === 'supplier' && bucket.kind === 'top'
  const party =
    bucket.key && !withheld
      ? {
          cui: bucket.key,
          name: daCompany ? daSupplierBucketName(bucket) : (partyNames?.get(`${dimension}:${bucket.key}`) ?? null),
          displayName: null,
          // The kind it was served as, and whether its row may link to the supplier's page: a company the API names only (PROC-KR9T).
          ...(daCompany ? { displayKind: bucket.displayKind ?? null, linked: isLinkedSupplierBucket(supplierGrain, bucket) } : {}),
        }
      : null
  return topPartyRowSchema.parse({
    authority: dimension === 'authority' ? party : null,
    supplier: dimension === 'supplier' ? party : null,
    grain,
    bucketKind: naturalPersons ? 'natural_person' : reserved === 'withheld' ? 'withheld_suppliers' : reserved === 'joint' ? 'joint_awards' : unnamed ? 'unnamed_supplier' : bucket.kind,
    flowCount,
    // The grain's ANCHOR money (valueSum) — identical to valueAwardedSum on
    // core grains; the call-off value on the calloff population.
    amountRonSum: bucket.valueSum ?? bucket.valueAwardedSum,
    amountPresentCount,
    amountMissingCount: subtractIntegerStrings(flowCount, amountPresentCount),
    firstFlowDate: null,
    lastFlowDate: null,
    evidenceRefsSample: [],
    shareOfScope: bucket.shareOfScope,
  })
}

export function mapCategoryBucket(
  bucket: RawProcurementBreakdownBucket,
  grain: ProcurementGrainAnalytics['grain'],
  divisions: readonly RawProcurementCpvDivision[],
): CategoryRow {
  const flowCount = requiredCount(bucket.recordCount, 'category.recordCount')
  const amountPresentCount = requiredCount(
    bucket.withValueCount,
    'category.withValueCount',
  )
  const division = bucket.key
    ? divisions.find((entry) => entry.divisionCode === bucket.key)
    : undefined
  return categoryRowSchema.parse({
    cpvDivisionCode: bucket.key,
    cpvDivisionLabelEn: division?.labelEn ?? null,
    cpvDivisionLabelRo: division?.labelRo ?? null,
    grain,
    bucketKind: bucket.kind,
    flowCount,
    amountRonSum: bucket.valueSum ?? bucket.valueAwardedSum,
    amountPresentCount,
    amountMissingCount: subtractIntegerStrings(flowCount, amountPresentCount),
    shareOfScope: bucket.shareOfScope,
  })
}

export function mapGrainAnalytics(
  aggregates: RawProcurementAggregates,
  divisions: readonly RawProcurementCpvDivision[],
  grain: ProcurementGrainAnalytics['grain'],
  partyNames?: ReadonlyMap<string, string>,
): ProcurementGrainAnalytics {
  const stats = mapStats(
    blockForGrain(aggregates.procurementStats.blocks, grain, 'procurementStats'),
  )
  const authorities = optionalBlockForGrain(aggregates.authorities, grain)
  const suppliers = optionalBlockForGrain(aggregates.suppliers, grain)
  const categories = optionalBlockForGrain(aggregates.categories, grain)
  return {
    grain: procurementAnalysisGrainSchema.parse(grain),
    stats,
    topAuthorities: (authorities?.buckets ?? []).map((bucket) =>
      mapPartyBucket(bucket, grain, 'authority', partyNames),
    ),
    topSuppliers: (suppliers?.buckets ?? []).map((bucket) =>
      mapPartyBucket(bucket, grain, 'supplier', partyNames),
    ),
    topCategories: (categories?.buckets ?? []).map((bucket) =>
      mapCategoryBucket(bucket, grain, divisions),
    ),
    meta: {
      authoritiesRankedBy:
        authorities?.rankedBy === 'count' || authorities?.rankedBy === 'value'
          ? authorities.rankedBy
          : null,
      suppliersRankedBy:
        suppliers?.rankedBy === 'count' || suppliers?.rankedBy === 'value'
          ? suppliers.rankedBy
          : null,
      categoriesRankedBy:
        categories?.rankedBy === 'count' || categories?.rankedBy === 'value'
          ? categories.rankedBy
          : null,
      authorities: authorities ? mapAnswerMeta(authorities.meta) : null,
      suppliers: suppliers ? mapAnswerMeta(suppliers.meta) : null,
      categories: categories ? mapAnswerMeta(categories.meta) : null,
    },
  }
}
