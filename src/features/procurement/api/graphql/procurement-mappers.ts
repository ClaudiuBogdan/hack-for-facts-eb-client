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
  contractDisplayTitleSchema,
  procurementSourceSystemSchema,
  procurementAnalysisGrainSchema,
  procurementAnswerMetaSchema,
  procurementStatsBlockSchema,
  procurementStatusSchema,
  contractKindSchema,
  topPartyRowSchema,
  type AuthorityProcurementSlice,
  type CategoryRow,
  type ContractModification,
  type ContractModificationRecord,
  type ContractRecord,
  type DirectAcquisitionRecord,
  type MonthlyPoint,
  type Party,
  type ProcedureRecord,
  type ProcurementGrain,
  type ProcurementGrainAnalytics,
  type ProcurementRecordSummary,
  type ProcurementSearchPage,
  type SupplierProcurementSlice,
  type SupplierRecordsPage,
  type TopPartyRow,
} from '@/schemas/procurement'
import type {
  RawProcurementAggregates,
  RawProcurementAnswerMeta,
  RawProcurementBreakdownBucket,
  RawProcurementContract,
  RawProcurementCpvDivision,
  RawProcurementDirectAcquisition,
  RawProcurementFlowRecord,
  RawProcurementModification,
  RawProcurementModificationTrailEntry,
  RawProcurementParty,
  RawProcurementProcedure,
  RawProcurementSupplierRecordsConnection,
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
const LINK_METHODS = new Set(['notice_no', 'authority_cui+contract_no'])

/** Unknown status tokens normalize to the first-class `'unknown'` — never a guess. */
function mapStatus(raw: string): ProcedureRecord['status'] {
  return STATUS_TOKENS.has(raw)
    ? (raw as ProcedureRecord['status'])
    : 'unknown'
}

function mapLinkMethod(
  raw: string | null,
): ContractModification['linkMethod'] {
  return raw !== null && LINK_METHODS.has(raw)
    ? (raw as NonNullable<ContractModification['linkMethod']>)
    : null
}

/** Unknown contract kinds are dropped to null (absent), not guessed. */
function mapContractKind(raw: string | null): ProcedureRecord['contractKind'] {
  const parsed = contractKindSchema.safeParse(raw)
  return parsed.success ? parsed.data : null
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

export function mapProcedure(raw: RawProcurementProcedure): ProcedureRecord {
  return {
    id: raw.id,
    grain: 'procedure',
    noticeNo: raw.noticeNo,
    noticeKind: raw.noticeKind,
    procedureType: raw.procedureType,
    contractKind: mapContractKind(raw.contractKind),
    title: raw.title,
    authority: mapParty(raw.authority),
    cpvCode: raw.cpvCode,
    cpvDivisionCode: raw.cpvDivisionCode,
    estimatedValueRon: raw.estimatedValueRon,
    awardedValueRon: raw.awardedValueRon,
    currency: raw.currency,
    value: raw.value,
    status: mapStatus(raw.status),
    countyName: raw.countyName,
    publicationDate: raw.publicationDate,
    stateDate: raw.stateDate,
    sourceSystem: procurementSourceSystemSchema.parse(raw.sourceSystem),
    sourceUrl: mapSourceUrl(raw.sourceUrl),
  }
}

export function mapModificationTrailEntry(
  raw: RawProcurementModificationTrailEntry,
): ContractModification {
  return {
    id: raw.id,
    contractId: raw.contractId,
    linkMethod: mapLinkMethod(raw.linkMethod),
    linkConfidence: raw.linkConfidence,
    modificationDate: raw.modificationDate,
    valueBeforeRon: raw.valueBeforeRon,
    valueAfterRon: raw.valueAfterRon,
    valueDeltaRon: raw.valueDeltaRon,
    modificationType: raw.modificationType,
  }
}

export function mapContract(raw: RawProcurementContract): ContractRecord {
  return {
    id: raw.id,
    grain: 'contract',
    contractNo: raw.contractNo,
    contractDate: raw.contractDate,
    procedureId: raw.procedureId,
    noticeNo: raw.noticeNo,
    title: raw.title,
    displayTitle:
      raw.displayTitle === null
        ? null
        : contractDisplayTitleSchema.parse({
            ...raw.displayTitle,
            sourceUrl: mapSourceUrl(raw.displayTitle.sourceUrl),
          }),
    authority: mapParty(raw.authority),
    supplier: mapParty(raw.supplier),
    cpvCode: raw.cpvCode,
    cpvDivisionCode: raw.cpvDivisionCode,
    valueRon: raw.valueRon,
    estimatedValueRon: raw.estimatedValueRon,
    currency: raw.currency,
    value: raw.value,
    status: mapStatus(raw.status),
    sourceSystem: procurementSourceSystemSchema.parse(raw.sourceSystem),
    sourceUrl: mapSourceUrl(raw.sourceUrl),
    isCanonical: raw.isCanonical,
    dupGroupId: raw.dupGroupId,
    canonicalValueSource: raw.canonicalValueSource,
    valueDisagreement: raw.valueDisagreement,
    modifications: (raw.modifications ?? []).map(mapModificationTrailEntry),
  }
}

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

export function mapModification(
  raw: RawProcurementModification,
): ContractModificationRecord {
  return {
    ...mapModificationTrailEntry(raw),
    grain: 'modification',
    authority: mapParty(raw.authority),
    supplier: mapParty(raw.supplier),
    contractNo: raw.contractNo,
    noticeNo: raw.noticeNo,
    sourceUrl: mapSourceUrl(raw.sourceUrl),
    parentContract: raw.parentContract
      ? {
          contractNo: raw.parentContract.contractNo,
          authority: mapParty(raw.parentContract.authority),
          supplier: mapParty(raw.parentContract.supplier),
        }
      : null,
  }
}

/** Dispatch a supplier-connection union node on `__typename`. */
export function mapFlowRecord(
  raw: RawProcurementFlowRecord,
): ContractRecord | DirectAcquisitionRecord {
  return raw.__typename === 'ProcurementContract'
    ? mapContract(raw)
    : mapDirectAcquisition(raw)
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

export function mapMonthly(
  countBlock: RawProcurementAggregates['recordSeries'][number],
  // Absent on counts-only populations (no value series is requested).
  valueBlock: RawProcurementAggregates['recordSeries'][number] | undefined,
): MonthlyPoint[] {
  const values = new Map(
    (valueBlock?.points ?? []).map((point) => [point.bucket, point.value]),
  )
  return (countBlock.points ?? []).map((point) => ({
    month: point.bucket,
    flowCount: requiredCount(point.value, 'record series point'),
    amountRonSum: values.get(point.bucket) ?? null,
    amountPresentCount: null,
    amountMissingCount: null,
  }))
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
  const recordSeries = blockForGrain(
    aggregates.recordSeries,
    grain,
    'recordSeries',
  )
  const valueSeries = blockForGrain(
    aggregates.valueSeries,
    grain,
    'valueSeries',
  )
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
    monthly: mapMonthly(recordSeries, valueSeries),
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
      recordSeries: mapAnswerMeta(recordSeries.meta),
      valueSeries: mapAnswerMeta(valueSeries.meta),
    },
  }
}

// ---------------------------------------------------------------------------
// Page bundles
// ---------------------------------------------------------------------------

export function mapSearchPage(options: {
  grain: ProcurementGrain
  records: readonly ProcurementRecordSummary[]
  total: number | null
  page: number
  pageSize: number
  provenance?: { engine: string; asOf: string | null } | null
  facets?: ReadonlyArray<{
    dimension: string
    otherCount: number
    buckets: ReadonlyArray<{ key: string; count: number }>
  }>
  highlights?: ReadonlyArray<{
    id: string
    title?: string | null
    authorityName?: string | null
    supplierName?: string | null
  }>
}): ProcurementSearchPage {
  // An unknown engine name is dropped rather than shown: a freshness claim we
  // cannot interpret is worse than none.
  const engine = options.provenance?.engine
  const asOf = options.provenance?.asOf ?? null
  const provenance =
    engine === 'opensearch'
      ? { engine: 'opensearch' as const, asOf }
      : engine === 'postgres'
        ? { engine: 'postgres' as const, asOf }
        : null
  return {
    grain: options.grain,
    records: [...options.records],
    page: {
      page: options.page,
      pageSize: options.pageSize,
      total: options.total,
    },
    provenance,
    ...(options.facets !== undefined && {
      facets: options.facets.map((facet) => ({
        dimension: facet.dimension,
        otherCount: facet.otherCount,
        buckets: facet.buckets.map((bucket) => ({ ...bucket })),
      })),
    }),
    ...(options.highlights !== undefined && {
      highlights: options.highlights.map((highlight) => ({
        id: highlight.id,
        ...(highlight.title != null && { title: highlight.title }),
        ...(highlight.authorityName != null && { authorityName: highlight.authorityName }),
        ...(highlight.supplierName != null && { supplierName: highlight.supplierName }),
      })),
    }),
  }
}

export function mapSupplierRecords(
  raw: RawProcurementSupplierRecordsConnection,
): SupplierRecordsPage {
  return {
    records: raw.edges.map((edge) => mapFlowRecord(edge.node)),
    total: raw.total,
    hasNextPage: raw.pageInfo.hasNextPage,
    endCursor: raw.pageInfo.endCursor,
  }
}

export function mapAuthoritySlice(parts: {
  authorityCui: string
  aggregates: RawProcurementAggregates
  divisions: readonly RawProcurementCpvDivision[]
  recentRecords: readonly ProcurementRecordSummary[]
  partyNames?: ReadonlyMap<string, string>
}): AuthorityProcurementSlice {
  const procedure = mapGrainAnalytics(
    parts.aggregates,
    parts.divisions,
    'procedure',
    parts.partyNames,
  )
  const contract = mapGrainAnalytics(
    parts.aggregates,
    parts.divisions,
    'contract',
    parts.partyNames,
  )
  const directAcquisition = mapGrainAnalytics(
    parts.aggregates,
    parts.divisions,
    'direct_acquisition',
    parts.partyNames,
  )
  const minMonths = [
    contract.stats.minMonth,
    directAcquisition.stats.minMonth,
    procedure.stats.minMonth,
  ]
    .filter((value): value is string => value !== null)
    .sort()
  const maxMonths = [
    contract.stats.maxMonth,
    directAcquisition.stats.maxMonth,
    procedure.stats.maxMonth,
  ]
    .filter((value): value is string => value !== null)
    .sort()
  const authorityName =
    parts.partyNames?.get(`authority:${parts.authorityCui}`) ?? null
  return {
    authorityCui: parts.authorityCui,
    authorityName,
    summary: {
      window: {
        from: minMonths[0] ?? null,
        to: maxMonths[maxMonths.length - 1] ?? null,
      },
      // Per family, never added together: no combined total exists until the overlap is measured (owner, 11 Nov 2026).
      contractValueRon: contract.stats.valueAwardedSum,
      directAcquisitionValueRon: directAcquisition.stats.valueAwardedSum,
      suppliersCount: null,
      contractsCount: contract.stats.recordCount,
      directAcquisitionsCount: directAcquisition.stats.recordCount,
      proceduresCount: procedure.stats.recordCount,
      firstSeen: minMonths[0] ?? null,
      lastSeen: maxMonths[maxMonths.length - 1] ?? null,
    },
    analysisByGrain: { contract, directAcquisition },
    recentRecords: [...parts.recentRecords],
  }
}

export function mapSupplierSlice(parts: {
  supplierCui: string
  supplierName?: string | null
  aggregates: RawProcurementAggregates
  divisions: readonly RawProcurementCpvDivision[]
  recentRecords: SupplierRecordsPage
  partyNames?: ReadonlyMap<string, string>
}): SupplierProcurementSlice {
  const contract = mapGrainAnalytics(
    parts.aggregates,
    parts.divisions,
    'contract',
    parts.partyNames,
  )
  const directAcquisition = mapGrainAnalytics(
    parts.aggregates,
    parts.divisions,
    'direct_acquisition',
    parts.partyNames,
  )
  const minMonths = [contract.stats.minMonth, directAcquisition.stats.minMonth]
    .filter((value): value is string => value !== null)
    .sort()
  const maxMonths = [contract.stats.maxMonth, directAcquisition.stats.maxMonth]
    .filter((value): value is string => value !== null)
    .sort()
  return {
    supplierCui: parts.supplierCui,
    supplierName: parts.supplierName ?? null,
    summary: {
      // Window falls back to the rollup month bounds when the stats dates are
      // absent (the schema requires strings; empty = nothing observed).
      window: {
        from: minMonths[0] ?? null,
        to: maxMonths[maxMonths.length - 1] ?? null,
      },
      // Per family, never added together (owner, 11 Nov 2026): no combined total until the overlap is measured.
      contractValueRon: contract.stats.valueAwardedSum,
      directAcquisitionValueRon: directAcquisition.stats.valueAwardedSum,
      buyersCount: null,
      contractsCount: contract.stats.recordCount,
      directAcquisitionsCount: directAcquisition.stats.recordCount,
      firstSeen: minMonths[0] ?? null,
      lastSeen: maxMonths[maxMonths.length - 1] ?? null,
    },
    analysisByGrain: { contract, directAcquisition },
    recentRecords: parts.recentRecords.records,
    // No procurement-API backing for cross-domain presence — unknown, not false.
    crossDomain: null,
  }
}
