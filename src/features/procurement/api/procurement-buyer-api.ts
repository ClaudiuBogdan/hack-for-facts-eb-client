import { readLargestDirect } from './procurement-direct-records'
import { newestKey } from '@/lib/disclosure-key'
import { daSupplierReads, type DaSupplierReads } from './procurement-da-release-status'
import { graphqlQuery, GRAPHQL_INVALID_INPUT_CODE, GraphQLRequestError, type GraphQLErrorEntry } from '@/lib/graphql/graphql-client'
import { isLegacyOffAnswer } from '@/lib/graphql/legacy-procurement'
import {
  buyerBreakdownSchema,
  buyerConcentrationSchema,
  buyerEntitySchema,
  buyerLabelsSchema,
  buyerSeriesSchema,
  buyerStatsSchema,
  procurementBuyerExtrasQuery,
  procurementBuyerQuery,
  type BuyerField,
  type BuyerFieldGroup,
  type RawBuyerBreakdown,
  type RawBuyerConcentration,
  type RawBuyerSeries,
  type RawBuyerStats,
} from './graphql/procurement-buyer-queries'
import { CUTOFF_UNREAD, readCutoffOutcome, readProcurementCutoff, untilAborted } from './procurement-cutoff'
import { PARTY_YEARS_DEADLINE_MS, partyYearFields, partyYearsOf } from './procurement-party-years'
import { withDeadline } from '@/lib/ssr/deadline-signal'
import { SIDE_READ_DEADLINE_MS, sideRead } from '@/lib/ssr/side-read'
import {
  buyerName,
  tidyAddress,
  type BuyerIdentity,
  type BuyerProfile,
  type BuyerRecords,
  type CountyShare,
  type GrainFigures,
  type MonthFigure,
  type SupplierRanking,
  type SupplierYears,
} from '../lib/buyer-model'
import { FRAMEWORKS_SCOPE } from '../lib/analytics-model'
import { levelCpvLeaves, readerCategories, type CategoryFigure, type CpvBucket } from '../lib/home-categories'
import { DIRECT_COMPARABLE_FROM, homeYear, truncatePartYear, type HomeParty, type RecentRecord, type YearPoint } from '../lib/home-model'
import { PROCUREMENT_CONTRACT_AWARD_ADDRESS_MIN_YEAR } from '@/schemas/procurement-contract-award-winner'
import {
  RECENT,
  directPublishedIn,
  needsCutoff,
  periodOf,
  profileFirstYear,
  profilePeriodOf,
  throughMonth,
  type Cutoff,
  type Period,
  type PeriodChoice,
  type PeriodScope,
  type ProfilePeriod,
} from '../lib/profile-period'
import { daSupplierBucketName, isLinkedDaSupplierBucket, isShownDaSupplierBucket, scrubDaSupplierBucket, scrubSupplierBucket } from '../lib/withheld-party'
import { caBuyerShown } from '../lib/contract-award-model'
import { PROCUREMENT_BUYER_SEAP_NAME_QUERY, buyerSeapNameResponseSchema } from './graphql/procurement-contract-award-queries'
import { isPersonCode } from '../lib/buyer-links'

/**
 * One buyer's page, read as:
 *
 * 1. The profile, three requests side by side (the API resolves one
 *    request's fields one after another): the keys (the year's suppliers,
 *    the top sellers since 2018, the buyer's county on its records), the
 *    figures (the year's populations and the year before, the years since
 *    2019, the months, supplier counties, procedures), and the contract
 *    awards' CPV levels for the reader's categories — and beside them the budget platform's
 *    identity record, which fails soft (`partial`), and SEAP's cutoff, the
 *    shared read (`procurement-cutoff.ts`). The year in progress waits for
 *    the cutoff, which bounds its reads (through its month, compared with
 *    nothing); a complete year starts at once.
 * 2. The follow-up, started as soon as the keys and the identity land:
 *    supplier names (and the buyer's own label), each top seller's years. It is
 *    read once more on a failure and then
 *    left out (`partial`, `namesUnread`): the page shows CUIs rather than
 *    nothing.
 * 3. The year's largest records, beside the rest.
 * 4. The direct purchases' CPV levels, in a request of their own once the
 *    profile is shown (`fetchProcurementBuyerDirectCategories`): with no
 *    rollup for them the API reads live rows, and a large buyer's run past
 *    its statement timeout. The page neither waits for them nor fails with
 *    them (owner, 23 November 2026).
 *
 * Measured on the dev API (2026-09-27): a large buyer's uncached profile took
 * ~2.4 s as one request with the front door's drilled CPV tree, and the
 * follow-up ~0.7 s after it (~3.1 s to first byte). Three requests side by
 * side, the CPV tree read flat per level, and the follow-up on the keys: ~1.0
 * –1.3 s.
 */

const DIRECT = { grain: 'direct_acquisition' } as const
const AWARDS = { grain: 'contract', recordKind: 'contract_award' } as const

/** The budget platform's `CUI` scalar takes at most ten digits; a longer identifier has no entity record to read. */
const ENTITY_CUI = /^\d{1,10}$/
/** The CPV levels read flat for the reader's categories, coarsest first: each alias ends with its level. */
const CPV_LEVELS = [
  ['Divisions', 'cpvDivision'],
  ['Groups', 'cpvGroup'],
  ['Classes', 'cpvClass'],
  ['Categories', 'cpvCategory'],
] as const

/** Top direct-purchase sellers since 2018 in the years matrix. */
const SPAN_SUPPLIERS = 8

// ──────────────────────────────────────────────────────────── mapping ──

function figures(stats: RawBuyerStats | undefined, sellers: RawBuyerConcentration | undefined): GrainFigures {
  const block = stats?.blocks[0]
  return {
    count: block?.recordCount ?? null,
    valued: block?.withValueCount ?? null,
    value: block?.valueAwardedSum ?? null,
    suppliers: sellers?.[0]?.supplierCount ?? null,
  }
}

function pointsOf(series: RawBuyerSeries | undefined): ReadonlyMap<string, number | null> {
  return new Map((series?.[0]?.points ?? []).map((point) => [point.bucket, point.value]))
}

function yearPoints(values: RawBuyerSeries | undefined, counts: RawBuyerSeries | undefined, to: number, from: number = DIRECT_COMPARABLE_FROM): YearPoint[] {
  const valueOf = pointsOf(values)
  const countOf = pointsOf(counts)
  const points: YearPoint[] = []
  for (let year = from; year <= to; year += 1) {
    const key = String(year)
    if (!valueOf.has(key) && !countOf.has(key)) continue
    points.push({ year, value: valueOf.get(key) ?? null, count: countOf.get(key) ?? null })
  }
  return points
}

/** The months of a calendar year, `YYYY-MM`. */
function calendarMonths(year: number): readonly string[] {
  return Array.from({ length: 12 }, (_, index) => `${year}-${String(index + 1).padStart(2, '0')}`)
}

function monthFigures(values: RawBuyerSeries | undefined, counts: RawBuyerSeries | undefined, months: readonly string[]): MonthFigure[] {
  const valueOf = pointsOf(values)
  const countOf = pointsOf(counts)
  return months.map((month) => ({ month, value: valueOf.get(month) ?? null, count: countOf.get(month) ?? null }))
}

/** Every month either series names, oldest first. */
function spanMonths(values: RawBuyerSeries | undefined, counts: RawBuyerSeries | undefined): MonthFigure[] {
  const valueOf = pointsOf(values)
  const countOf = pointsOf(counts)
  return [...new Set([...valueOf.keys(), ...countOf.keys()])].sort().map((month) => ({ month, value: valueOf.get(month) ?? null, count: countOf.get(month) ?? null }))
}

/**
 * A supplier bucket keyed by a 13-digit code (a person's), whatever kind it was served under: kept as an unnamed
 * supplier with a neutral key, its code and name dropped before the profile is kept, serialised (the server's seed) or
 * rendered (root's condition). Any other bucket goes on to the grain's own scrub.
 */
function withoutPersonCode<B extends { readonly key: string | null; readonly displayKind?: string | null; readonly displayName?: string | null }>(scrub: (bucket: B, index: number) => B) {
  return (bucket: B, index: number): B => (isPersonCode(bucket.key) ? { ...bucket, key: `unnamed-${index}`, displayKind: null, displayName: null } : scrub(bucket, index))
}

/** A record's supplier with a person's code: withheld, as a supplier the API does not name. */
function recordWithoutPersonCode(record: RecentRecord): RecentRecord {
  const party = (winner: HomeParty): HomeParty => (isPersonCode(winner.cui) ? { cui: null, name: '', withheld: true } : winner)
  return { ...record, winners: record.winners.map(party) }
}

function topBuckets(raw: RawBuyerBreakdown | undefined) {
  return (raw?.[0]?.buckets ?? []).flatMap((bucket) => (bucket.kind === 'top' && bucket.key ? [{ ...bucket, key: bucket.key }] : []))
}

/** The `other` bucket's records, when it holds any. */
function restOf(raw: RawBuyerBreakdown | undefined): SupplierRanking['rest'] {
  const other = (raw?.[0]?.buckets ?? []).find((bucket) => bucket.kind === 'other')
  const count = other?.recordCount ?? 0
  return other && count > 0 ? { count, value: other.valueSum ?? null } : null
}

function supplierRanking(raw: RawBuyerBreakdown | undefined): SupplierRanking {
  return {
    rankedBy: raw?.[0]?.rankedBy === 'value' ? 'value' : 'count',
    rows: topBuckets(raw).map((bucket) => ({ cui: bucket.key, count: bucket.recordCount ?? 0, value: bucket.valueSum, share: bucket.shareOfScope, displayKind: bucket.displayKind ?? null, displayName: bucket.displayName ?? null })),
  }
}

function cpvBuckets(raw: RawBuyerBreakdown | undefined): readonly CpvBucket[] {
  return (raw?.[0]?.buckets ?? []).map((bucket) => ({
    key: bucket.key,
    kind: bucket.kind,
    count: bucket.recordCount ?? 0,
    value: bucket.valueSum,
    valued: bucket.withValueCount ?? null,
  }))
}

export type RawBuyerProfile = Readonly<Record<string, unknown>>

/**
 * The profile's reads, one alias each; the fields are the document and the
 * variables at once. The year's reads are the period's: a complete year, or
 * the year in progress through its cutoff month.
 */
/** Every supplier read allowed: the legacy analysis with D6 off. */
const ALL_SUPPLIER_READS: DaSupplierReads = { figures: true, places: true, known: true }

export function buyerProfileFields(cui: string, period: Period, latest: number, reads: DaSupplierReads = ALL_SUPPLIER_READS): BuyerField[] {
  const part = latest + 1
  const own = { authorityCui: cui }
  const inPeriod = { ...own, ...period.scope }
  const span = { from: `${DIRECT_COMPARABLE_FROM}-01`, to: `${part}-12` }
  // The contract awards' years from as early as an address may name: the API counts them from its floor, and the page
  // keeps the years from its own first one (`profileFirstYear`), so a floor moved earlier needs no change here.
  const awardSpan = { from: `${PROCUREMENT_CONTRACT_AWARD_ADDRESS_MIN_YEAR}-01`, to: `${part}-12` }
  // A year before 2018 has contract awards only (owner, 1 December 2026): none of its direct purchases is read.
  const direct = directPublishedIn(period)
  const fields: BuyerField[] = [
    ...(direct ? [{ alias: 'direct', kind: 'stats' as const, scope: { ...inPeriod, ...DIRECT } }] : []),
    // The year before only where it compares: not before 2019 (legacy rows), nor for the year in progress.
    ...(period.before && direct ? [{ alias: 'directPrev', kind: 'stats' as const, scope: { ...own, ...period.before, ...DIRECT } }] : []),
    { alias: 'awards', kind: 'stats', scope: { ...inPeriod, ...AWARDS } },
    { alias: 'frameworks', kind: 'stats', scope: { ...inPeriod, ...FRAMEWORKS_SCOPE } },
    // Distinct firms over the whole period: the last twelve months span two calendar years, whose counts do not add up.
    // Direct purchases' supplier figures — not while D6 is enforced and the release is off (the API refuses them).
    ...(reads.figures && direct ? [{ alias: 'directSellers', kind: 'concentration' as const, scope: { ...inPeriod, ...DIRECT } }] : []),
    { alias: 'directYearsValue', kind: 'series', scope: { ...own, ...DIRECT, ...span }, args: 'bucket: year, measure: valueAwardedSum' },
    { alias: 'directYearsCount', kind: 'series', scope: { ...own, ...DIRECT, ...span }, args: 'bucket: year, measure: recordCount' },
    { alias: 'awardYearsCount', kind: 'series', scope: { ...own, ...AWARDS, ...awardSpan }, args: 'bucket: year, measure: recordCount' },
    // The chart's column for the year in progress, by month: cut at each population's own cutoff.
    { alias: 'directPartValue', kind: 'series', scope: { ...own, year: part, ...DIRECT }, args: 'bucket: month, measure: valueAwardedSum' },
    { alias: 'directPartCount', kind: 'series', scope: { ...own, year: part, ...DIRECT }, args: 'bucket: month, measure: recordCount' },
    { alias: 'awardPartCount', kind: 'series', scope: { ...own, year: part, ...AWARDS }, args: 'bucket: month, measure: recordCount' },
    // Every month since 2018 through the year in progress, whatever the period: the months grid and the typical year.
    { alias: 'directSpanValue', kind: 'series', scope: { ...own, ...DIRECT, ...span }, args: 'bucket: month, measure: valueAwardedSum' },
    { alias: 'directSpanCount', kind: 'series', scope: { ...own, ...DIRECT, ...span }, args: 'bucket: month, measure: recordCount' },
    ...(direct
      ? [
          { alias: 'directMonthsValue', kind: 'series' as const, scope: { ...inPeriod, ...DIRECT }, args: 'bucket: month, measure: valueAwardedSum' },
          { alias: 'directMonthsCount', kind: 'series' as const, scope: { ...inPeriod, ...DIRECT }, args: 'bucket: month, measure: recordCount' },
        ]
      : []),
    ...(reads.figures && direct ? [{ alias: 'directSuppliers', kind: 'breakdown' as const, scope: { ...inPeriod, ...DIRECT }, args: 'dimension: supplier, topN: 10, rankBy: value' }] : []),
    // As many firms as the page lists (eight); the reserved groups come beside them, and the rest in `other`.
    { alias: 'awardSuppliers', kind: 'breakdown', scope: { ...inPeriod, ...AWARDS }, args: 'dimension: supplier, topN: 8, rankBy: count' },
    // Where the firms are — not with direct acquisitions release 1, which serves no supplier place (D6: a place can name a person).
    ...(reads.places && direct ? [{ alias: 'directCounties', kind: 'breakdown' as const, scope: { ...inPeriod, ...DIRECT }, args: 'dimension: supplierCounty, topN: 42, rankBy: value' }] : []),
    { alias: 'procedures', kind: 'breakdown', scope: { ...inPeriod, ...AWARDS }, args: 'dimension: procedureType, topN: 8, rankBy: count' },
    { alias: 'buyerCounty', kind: 'breakdown', scope: { ...own, ...DIRECT }, args: 'dimension: buyerCounty, topN: 1, rankBy: count' },
    ...(reads.figures
      ? [
          {
            alias: 'spanSuppliers',
            kind: 'breakdown' as const,
            scope: { ...own, ...DIRECT, from: `${DIRECT_COMPARABLE_FROM}-01`, to: `${latest}-12` },
            args: `dimension: supplier, topN: ${SPAN_SUPPLIERS}, rankBy: value`,
          },
        ]
      : []),
  ]
  // The direct purchases' levels are a request of their own (`buyerDirectCategoryFields`): the profile does not wait for them.
  fields.push(...cpvLevelFields('awards', inPeriod, AWARDS))
  return fields.map((field) => ({ ...field, group: groupOf(field.alias) }))
}

/**
 * One flat read per CPV level, not the front door's drilled tree: fewer reads, finer everywhere. Each level
 * keeps what the next does not hold (`levelCpvLeaves`), so a large buyer's codes past the API's hundred stay with their parent
 * code: a little precision lost, no money.
 */
function cpvLevelFields(grain: 'direct' | 'awards', inPeriod: Readonly<Record<string, unknown>>, base: Readonly<Record<string, unknown>>): BuyerField[] {
  return CPV_LEVELS.map(([level, dimension]) => ({ alias: `${grain}${level}`, kind: 'breakdown', scope: { ...inPeriod, ...base }, args: `dimension: ${dimension}, topN: 100, rankBy: value` }))
}

/** The verdicts that answer: `degraded` answers with a gap the API discloses; `abstained`, or none, does not. */
const ANSWERED = new Set(['served', 'degraded'])

/** A profile's period as its reads scoped it (`periodOf`): to SEAP's cutoff month when it stops there, else the calendar year. */
function scopeOf(period: ProfilePeriod): PeriodScope {
  return period.through ? { from: period.from, to: period.through } : { year: period.year }
}

/** The direct purchases' CPV levels for a profile's own period: the band never shows another period's categories. */
export function buyerDirectCategoryFields(cui: string, period: ProfilePeriod): BuyerField[] {
  return cpvLevelFields('direct', { authorityCui: cui, ...scopeOf(period) }, DIRECT).map((field) => ({ ...field, withVerdict: true }))
}

/** Whether every level answered: a level missing, abstained (the API's gate shut, its buckets empty) or with no verdict is no answer, never „none". */
function answeredEveryLevel(raw: RawBuyerProfile, fields: readonly BuyerField[]): boolean {
  return fields.every((field) => {
    const blocks = buyerBreakdownSchema.safeParse(raw[field.alias] ?? null)
    return blocks.success && blocks.data.length > 0 && blocks.data.every((block) => block.buckets !== null && ANSWERED.has(block.meta?.answerability ?? ''))
  })
}

/** A grain's CPV levels, read flat, as the reader's categories; a level not read is no bucket. */
function categoriesOf(raw: RawBuyerProfile, grain: 'direct' | 'awards'): readonly CategoryFigure[] {
  const breakdown = (alias: string) => (raw[alias] === undefined ? [] : buyerBreakdownSchema.parse(raw[alias]))
  const { leaves, unknown } = levelCpvLeaves(CPV_LEVELS.map(([level]) => cpvBuckets(breakdown(`${grain}${level}`))))
  return readerCategories(leaves, unknown)
}

const KEY_ALIASES = new Set(['directSuppliers', 'awardSuppliers', 'spanSuppliers', 'buyerCounty'])

/**
 * The framework agreements signed, in a request of their own: the API refuses
 * a framework read while legacy procurement is off (`INVALID_INPUT` on the
 * field naming `frameworkRole` today; an abstained block once the server is
 * fixed), and that must not take the page with it.
 */
const FRAMEWORKS_ALIAS = 'frameworks'

function groupOf(alias: string): BuyerFieldGroup {
  if (KEY_ALIASES.has(alias)) return 'keys'
  if (alias === FRAMEWORKS_ALIAS) return 'frameworks'
  if (CPV_LEVELS.some(([level]) => alias.endsWith(level))) return 'categories'
  return 'figures'
}

/** The buyer's name in the budget platform's record of it; null without one, or where the record is named by the code itself. */
function recordedName(raw: RawBuyerProfile, cui: string): string | null {
  const entity = buyerEntitySchema.parse(raw.entity ?? null)
  const own = [entity?.organization?.name, entity?.reference?.name].find((name) => name && name !== cui) ?? ''
  return buyerName(own, entity?.territory ?? null, entity?.reference?.isTerritorialExecutive ?? false) || null
}

const NO_SEAP_NAME: { readonly name: string | null; readonly failed: boolean } = { name: null, failed: false }

/** The name SEAP gives a buyer that no register names; a failed read is no name, and the profile is then read again. */
async function readSeapName(cui: string, signal: AbortSignal | undefined): Promise<typeof NO_SEAP_NAME> {
  // The contract awards' codes are 2 to 10 digits: the API refuses any other.
  if (!/^[1-9]\d{1,9}$/u.test(cui)) return NO_SEAP_NAME
  try {
    const raw = await graphqlQuery<unknown>(PROCUREMENT_BUYER_SEAP_NAME_QUERY, { buyerFiscalCode: cui }, { operationName: 'ProcurementBuyerSeapName', signal })
    const shown = caBuyerShown(buyerSeapNameResponseSchema.parse(raw).summary.buyer)
    return { name: shown.kind === 'company' && shown.fromSeap && shown.name ? buyerName(shown.name, null, false) : null, failed: false }
  } catch {
    return { name: null, failed: true }
  }
}

/** The profile's three requests, merged and mapped with SEAP's cutoff; names, the matrix and the county share are the follow-up's; the direct purchases' categories are their own read. */
export function mapBuyerProfile(
  raw: RawBuyerProfile,
  cui: string,
  period: Period,
  latest: number,
  cutoff: Cutoff,
  firstYear: number = DIRECT_COMPARABLE_FROM,
): Omit<BuyerProfile, 'names' | 'supplierYears' | 'countyShare' | 'partial' | 'namesUnread' | 'firmsByYear'> {
  const part = latest + 1
  const stats = (alias: string) => buyerStatsSchema.parse(raw[alias])
  // A read not made (the switch state left it out) is no figure: an empty answer, said by the field that needs it.
  const sellers = (alias: string) => (raw[alias] === undefined ? [] : buyerConcentrationSchema.parse(raw[alias]))
  const series = (alias: string) => buyerSeriesSchema.parse(raw[alias])
  const breakdown = (alias: string) => (raw[alias] === undefined ? [] : buyerBreakdownSchema.parse(raw[alias]))
  const entity = buyerEntitySchema.parse(raw.entity ?? null)

  // One date covers the page: the chart's year in progress stops where the page's reads do, at the earlier population's cutoff.
  const partThrough = throughMonth(part, cutoff)
  const directYears = truncatePartYear(
    yearPoints(series('directYearsValue'), series('directYearsCount'), part),
    monthFigures(series('directPartValue'), series('directPartCount'), calendarMonths(part)),
    part,
    partThrough,
  )
  // From the page's first year, never after the year it shows: a floor moved earlier is read, not assumed.
  const first = Math.min(firstYear, period.kind === 'year' ? period.year : firstYear)
  const awardYears = truncatePartYear(
    yearPoints(undefined, series('awardYearsCount'), part, first),
    monthFigures(undefined, series('awardPartCount'), calendarMonths(part)),
    part,
    partThrough,
  )
  const territory = entity?.territory ?? null
  const reference = entity?.reference ?? null
  const townHall = reference?.isTerritorialExecutive ?? false
  const population = entity?.annualPopulation?.population ?? null
  const identity: BuyerIdentity = {
    cui,
    name: recordedName(raw, cui) ?? cui,
    entityType: reference?.entityType ?? null,
    isTownHall: townHall,
    place: territory,
    population: townHall && population !== null && entity?.annualPopulation ? { year: entity.annualPopulation.year, value: population } : null,
    address: tidyAddress(reference?.address ?? null),
    hasBudget: entity?.budget?.presence ?? false,
  }
  // Not read with direct acquisitions release 1 (no supplier place): no rows, and the band is left out.
  const supplierPlaces = raw.directCounties === undefined ? [] : breakdown('directCounties')
  const counties: CountyShare[] = topBuckets(supplierPlaces).map((bucket) => ({
    code: bucket.key,
    count: bucket.recordCount ?? 0,
    value: bucket.valueSum,
    share: bucket.shareOfScope,
  }))

  return {
    identity,
    period: profilePeriodOf(period),
    latest,
    county: territory?.countyCode ?? topBuckets(breakdown('buyerCounty'))[0]?.key ?? null,
    // A year with contract awards only reads no direct purchase: its figures are unknown, never „none".
    direct: raw.direct === undefined ? figures(undefined, undefined) : figures(stats('direct'), sellers('directSellers')),
    directPrev: period.before && raw.directPrev !== undefined ? figures(stats('directPrev'), undefined) : null,
    awards: figures(stats('awards'), undefined),
    // Not answered (the API's build has no framework roles): no figure, and the page leaves it out.
    frameworks: raw[FRAMEWORKS_ALIAS] === undefined ? null : (stats(FRAMEWORKS_ALIAS).blocks[0]?.recordCount ?? null),
    directYears,
    awardYears,
    firstYear: first,
    directPublished: directPublishedIn(period),
    partYear: directYears.some((point) => point.year === part) || awardYears.some((point) => point.year === part) ? part : null,
    cutoff: partThrough ? { direct: partThrough, contract: partThrough } : cutoff,
    directMonths: raw.directMonthsValue === undefined ? [] : monthFigures(series('directMonthsValue'), series('directMonthsCount'), period.months),
    directMonthsAll: spanMonths(raw.directSpanValue === undefined ? undefined : series('directSpanValue'), raw.directSpanCount === undefined ? undefined : series('directSpanCount')),
    directShares: raw.directSellers === undefined ? null : { top1: sellers('directSellers')[0]?.top1Share ?? null, top5: sellers('directSellers')[0]?.top5Share ?? null },
    // D6: an unclassified supplier's CUI never enters the profile the page keeps and serialises.
    directSuppliers:
      raw.directSuppliers === undefined
        ? null
        : supplierRanking(breakdown('directSuppliers').map((block) => ({ ...block, buckets: block.buckets?.map(withoutPersonCode(scrubDaSupplierBucket)) ?? null }))),
    // Contract awards (owner, 28 November 2026): as the API serves each bucket — a firm's, or a reserved group — kept as the
    // direct purchases' are; never named through the registry.
    awardSuppliers: {
      ...supplierRanking(breakdown('awardSuppliers').map((block) => ({ ...block, buckets: block.buckets?.map(withoutPersonCode(scrubSupplierBucket('contract'))) ?? null }))),
      rest: restOf(breakdown('awardSuppliers')),
    },
    // DA-009: the years' sellers are said as their own buckets of that ranking were served; the period's ranking
    // rows carry theirs. One ranking never names another's row: each is read on its own.
    // No 13-digit code among them: a person's code has no years read, no name kept and no link (root's condition).
    daNames: new Map(topBuckets(breakdown('spanSuppliers')).flatMap((bucket) => (isShownDaSupplierBucket(bucket) && !isPersonCode(bucket.key) ? [[bucket.key, daSupplierBucketName(bucket)] as const] : []))),
    daLinked: new Set(topBuckets(breakdown('spanSuppliers')).flatMap((bucket) => (isLinkedDaSupplierBucket(bucket) && !isPersonCode(bucket.key) ? [bucket.key] : []))),
    categories: { contract: categoriesOf(raw, 'awards') },
    supplierCounties: counties,
    supplierPlaces: raw.directCounties !== undefined,
    supplierCountiesRankedBy: supplierPlaces[0]?.rankedBy === 'count' ? 'count' : 'value',
    procedures: topBuckets(breakdown('procedures')).map((bucket) => ({ key: bucket.key, count: bucket.recordCount ?? 0 })),
    proceduresUnlisted: (breakdown('procedures')[0]?.buckets ?? [])
      .filter((bucket) => bucket.kind !== 'top' || bucket.key === null)
      .reduce((sum, bucket) => sum + (bucket.recordCount ?? 0), 0),
  }
}

// ──────────────────────────────────────────────────────── the extras ──

interface BuyerExtras {
  readonly names: ReadonlyMap<string, string>
  readonly supplierYears: readonly SupplierYears[]
}

/** Each top seller's years. No share of the county is read: the page shows none (owner: the first supplier's share instead). */
export function buyerExtrasFields(cui: string, latest: number, spanSuppliers: readonly string[]): BuyerField[] {
  return spanSuppliers.map((supplier, index) => ({
    alias: `s${index}`,
    kind: 'series',
    scope: { authorityCui: cui, supplierCui: supplier, ...DIRECT, from: `${DIRECT_COMPARABLE_FROM}-01`, to: `${latest}-12` },
    args: 'bucket: year, measure: valueAwardedSum',
  }))
}

/** What the follow-up needs from the keys: the top sellers' CUIs. No supplier is named through the registry. */
export function buyerKeysOf(raw: RawBuyerProfile): { readonly spanSuppliers: readonly string[] } {
  // A read the switch state left out (D6 enforced, the release off) is absent, not malformed; one asked for parses strictly.
  const breakdown = (alias: string) => (raw[alias] === undefined ? [] : buyerBreakdownSchema.parse(raw[alias]))
  // D6: only a direct-purchase supplier the API shows has years of its own to read. DA-009, and for contract awards
  // too (owner, 28 November 2026): no supplier is looked up by name — each bucket carries the API's own.
  // A 13-digit code is never sent on, nor its years read: a person's (root's condition).
  const spanSuppliers = topBuckets(breakdown('spanSuppliers')).filter((bucket) => isShownDaSupplierBucket(bucket) && !isPersonCode(bucket.key)).map((bucket) => bucket.key)
  return { spanSuppliers }
}

/** Names positionally (the spine answers each CUI in order, `unavailable` without one); only a `named` label is used. */
export function mapBuyerExtras(
  raw: RawBuyerProfile,
  cuis: readonly string[],
  spanSuppliers: readonly string[],
  latest: number,
): BuyerExtras {
  const names = new Map<string, string>()
  buyerLabelsSchema.parse(raw.labels ?? []).forEach((label, index) => {
    const cui = cuis[index]
    if (cui && label.status === 'named' && label.canonicalName) names.set(cui, buyerName(label.canonicalName, null, false))
  })
  const supplierYears = spanSuppliers.map((supplier, index): SupplierYears => {
    const valueOf = pointsOf(buyerSeriesSchema.parse(raw[`s${index}`]))
    const years = Array.from({ length: latest - DIRECT_COMPARABLE_FROM + 1 }, (_, offset) => {
      const year = DIRECT_COMPARABLE_FROM + offset
      return { year, value: valueOf.get(String(year)) ?? null }
    })
    return { cui: supplier, years, total: years.reduce((sum, point) => sum + (point.value ?? 0), 0) }
  })
  return { names, supplierYears }
}

// ─────────────────────────────────────────────────────────── the reads ──

const FIRM_YEARS_ALIAS = 'firmsByYear'

/** The distinct firms the buyer bought from directly, per calendar year since 2018 (`partyYearFields`). */
export function buyerFirmYearFields(cui: string, latest: number, partThrough: string | null): BuyerField[] {
  return partyYearFields({ alias: FIRM_YEARS_ALIAS, scope: { authorityCui: cui }, measure: 'distinctSuppliers', latest, partThrough })
}

const PROFILE_REQUESTS: readonly { readonly group: BuyerFieldGroup; readonly operationName: string }[] = [
  { group: 'keys', operationName: 'ProcurementBuyerKeys' },
  { group: 'figures', operationName: 'ProcurementBuyerFigures' },
  { group: 'categories', operationName: 'ProcurementBuyerCategories' },
]

/** The API's refusal of a framework read while its build reports no framework roles (legacy procurement off): this code, on the field, naming the role. */
const FRAMEWORK_ROLE = 'frameworkRole'

/**
 * The API refused the framework read itself, and for that reason only: every
 * error on the field alone, either its capability refusal (`INVALID_INPUT`
 * naming `frameworkRole`) or legacy procurement's own off answer — which is
 * also what the transport replays for a legacy read it does not send. Any
 * other answer (a busy analysis, an outage) stays a failure, read again.
 */
export function isFrameworksRefused(error: unknown): boolean {
  if (!(error instanceof GraphQLRequestError) || error.status !== undefined) return false
  const entries = error.graphQLErrors
  if (entries.length === 0) return false
  const onField = (entry: GraphQLErrorEntry) => entry.path === undefined || (entry.path.length === 1 && entry.path[0] === FRAMEWORKS_ALIAS)
  const refused = (entry: GraphQLErrorEntry) =>
    isLegacyOffAnswer([entry]) || (entry.extensions?.code === GRAPHQL_INVALID_INPUT_CODE && entry.path !== undefined && typeof entry.message === 'string' && entry.message.includes(FRAMEWORK_ROLE))
  return entries.every((entry) => onField(entry) && refused(entry))
}

/** The framework agreements' read, a legacy one: refused, it is no figure (`FRAMEWORKS_ALIAS`); any other failure fails the profile, as before. */
async function readFrameworks(fields: readonly BuyerField[], signal?: AbortSignal): Promise<RawBuyerProfile> {
  const own = fields.filter((field) => field.group === 'frameworks')
  if (own.length === 0) return {}
  const operationName = 'ProcurementBuyerFrameworks'
  const variables: Record<string, unknown> = Object.fromEntries(own.map((field) => [field.alias, field.scope]))
  try {
    // Not marked `legacy`: the API answers it with legacy procurement off (dev, 1 December 2026), and a legacy read is not
    // sent for a minute after any legacy-off answer in the process — the buyer's own legacy contracts list gives one on
    // every render — so the count was served to the first render and dropped from every render after it.
    return await graphqlQuery<RawBuyerProfile>(procurementBuyerQuery(operationName, own, false), variables, { operationName, signal })
  } catch (error) {
    if (!signal?.aborted && isFrameworksRefused(error)) return {}
    throw error
  }
}

/**
 * The budget platform's record of the buyer (type, place, population,
 * address, budget), in a request of its own: an error there must not take the
 * procurement page with it, so a failed read is no record — the page names
 * the buyer by its label or its CUI and places it by its records' county. A
 * late one has failed too (`sideRead`): the label then names the buyer. A
 * reader who left fails it.
 */
async function readBuyerIdentity(cui: string, year: number, signal?: AbortSignal): Promise<{ readonly raw: RawBuyerProfile; readonly failed: boolean }> {
  // A CUI the platform cannot hold has no record: not a failure.
  if (!ENTITY_CUI.test(cui)) return { raw: {}, failed: false }
  const raw = await sideRead(
    (limit) =>
      graphqlQuery<RawBuyerProfile>(
        procurementBuyerQuery('ProcurementBuyerIdentity', [], true),
        { entityCui: cui, populationYear: year },
        { operationName: 'ProcurementBuyerIdentity', signal: limit },
      ),
    signal,
  )
  return raw === undefined ? { raw: {}, failed: true } : { raw, failed: false }
}

/**
 * The buyer's page for a period. The profile is three requests side by side —
 * the API resolves one request's fields one after another — and the
 * follow-up starts as soon as the keys land, beside the figures and the CPV
 * tree. A follow-up that fails twice leaves the page `partial` (CUIs, no
 * matrix, no county share) rather than failing it, as does a cutoff that
 * cannot be read; a reader who left fails it.
 *
 * `onNaming` is handed the buyer's name as it is read, apart from the
 * profile: a server render whose keys, figures, categories or frameworks
 * failed can still say whose page it is.
 */
export async function fetchProcurementBuyer(cui: string, choice: PeriodChoice, signal?: AbortSignal, onNaming?: (name: Promise<string | null>) => void): Promise<BuyerProfile> {
  const latest = homeYear()
  // Late on the server it has failed: the page describes the last complete year, and the shared read goes on for the next page.
  const cutoffRead = sideRead(() => readCutoffOutcome(latest), signal).then((outcome) => outcome ?? CUTOFF_UNREAD)
  // Handled at once too: a complete year awaits it only with the rest, so a reader who leaves while the release status is read
  // would leave its rejection unhandled.
  cutoffRead.catch(() => undefined)
  // The budget platform's record needs no period — the population is the last complete year's for any period reaching past it —
  // so it starts at once.
  const identityRead = readBuyerIdentity(cui, choice === RECENT ? latest : Math.min(choice, latest), signal)
  // Handled at once: it is awaited only with the rest, after the cutoff, so a reader who leaves meanwhile would leave its rejection unhandled.
  identityRead.catch(() => undefined)
  // The last twelve months and the year in progress wait for the cutoff, which bounds their reads; a complete year starts at once.
  const period = periodOf(choice, latest, needsCutoff(choice, latest) ? (await cutoffRead).cutoff : null)
  // The last twelve months could not be told (no cutoff): the page describes the last complete year, served once and read again.
  const fellBack = choice === RECENT && period.kind !== 'recent'
  const reads = await daSupplierReads()
  const fields = buyerProfileFields(cui, period, latest, reads)
  const [keysRead, figuresRead, categoriesRead] = PROFILE_REQUESTS.map(({ group, operationName }) => {
    const own = fields.filter((field) => field.group === group)
    const variables: Record<string, unknown> = Object.fromEntries(own.map((field) => [field.alias, field.scope]))
    return graphqlQuery<RawBuyerProfile>(procurementBuyerQuery(operationName, own, false), variables, { operationName, signal })
  }) as [Promise<RawBuyerProfile>, Promise<RawBuyerProfile>, Promise<RawBuyerProfile>]
  const frameworksRead = readFrameworks(fields, signal)
  // The firms per year: a supplier figure (not read while the API refuses them), in a request of its own under its own
  // short deadline. It never rejects, so it can neither fail the profile nor hold it, and it never marks it partial.
  const firmsRead: Promise<RawBuyerProfile | null> = reads.figures
    ? cutoffRead
        .then((outcome) => {
          const own = buyerFirmYearFields(cui, latest, throughMonth(latest + 1, outcome.cutoff))
          const variables: Record<string, unknown> = Object.fromEntries(own.map((field) => [field.alias, field.scope]))
          return graphqlQuery<RawBuyerProfile>(procurementBuyerQuery('ProcurementBuyerFirmYears', own, false), variables, {
            operationName: 'ProcurementBuyerFirmYears',
            signal: withDeadline(signal, PARTY_YEARS_DEADLINE_MS),
          })
        })
        .catch(() => null)
    : Promise.resolve(null)

  // D6: the follow-up sends the keys' codes (the suppliers ranked); none is sent once a newer publication has been seen
  // since they were read — taken when the keys arrive, not after the identity, which can come later.
  // Keys that could not be read fail the profile, and nothing is left to follow up.
  const keysSeen = keysRead.catch(() => null).then((raw) => ({ raw, seen: newestKey() }))
  const extrasRead = Promise.all([keysSeen, identityRead]).then(async ([{ raw: keysRaw, seen: seenWithKeys }, identity]): Promise<BuyerExtras | null> => {
    if (keysRaw === null) return null
    const recorded = recordedName(identity.raw, cui)
    const found = buyerKeysOf({ ...keysRaw, ...identity.raw })
    // The buyer's own label rides along: it names the page when the budget platform has no record of the buyer.
    // The registry names the buyer itself only (its identity's fallback): no supplier, on either grain.
    const keys = { ...found, cuis: [cui] }
    const extraFields = buyerExtrasFields(cui, latest, keys.spanSuppliers)
    const readExtras = async (limit: AbortSignal | undefined) => {
      const variables: Record<string, unknown> = Object.fromEntries(extraFields.map((field) => [field.alias, field.scope]))
      variables.cuis = keys.cuis
      const raw = await graphqlQuery<RawBuyerProfile>(procurementBuyerExtrasQuery(extraFields), variables, { operationName: 'ProcurementBuyerExtras', signal: limit, disclosureSeen: seenWithKeys })
      return mapBuyerExtras(raw, keys.cuis, keys.spanSuppliers, latest)
    }
    const read = await sideRead(
      (limit) =>
        readExtras(limit).catch((error: unknown) => {
          // A reader who left, or a read past its limit, gets no second read.
          if (limit?.aborted) throw error
          return readExtras(limit)
        }),
      signal,
      // Without a record the label is what names the page: it may take as long as the page itself.
      { ms: recorded === null ? Infinity : SIDE_READ_DEADLINE_MS },
    )
    return read ?? null
  })
  // Read by a server render whose profile failed, and by nobody else. The budget record alone: it says that the code is an
  // institution's. A label says only how a code is called, buyer or not, and without the profile nothing says which.
  const naming = identityRead.then((identity) => recordedName(identity.raw, cui))
  naming.catch(() => undefined)
  onNaming?.(naming)

  // No register names it — neither the budget record nor the label, both read: the name SEAP gives, beside the other reads.
  const seapRead = Promise.all([identityRead, extrasRead]).then(([identity, extras]) =>
    extras && !identity.failed && !recordedName(identity.raw, cui) && !extras.names.get(cui) ? readSeapName(cui, signal) : NO_SEAP_NAME,
  )
  seapRead.catch(() => undefined)

  const [keysRaw, figuresRaw, frameworksRaw, categoriesRaw, identity, extras, cutoff, firmsRaw, seap] = await Promise.all([
    keysRead,
    figuresRead,
    frameworksRead,
    categoriesRead,
    identityRead,
    extrasRead,
    cutoffRead,
    firmsRead,
    seapRead,
  ])
  const firmsByYear = partyYearsOf(firmsRaw, FIRM_YEARS_ALIAS)
  const mapped = mapBuyerProfile({ ...keysRaw, ...figuresRaw, ...frameworksRaw, ...categoriesRaw, ...identity.raw }, cui, period, latest, cutoff.cutoff, profileFirstYear(cutoff.contractFloor))
  // The contract counts unread — the framework read refused, or the contract analysis abstaining (legacy procurement off at the
  // API): the page says them unavailable, and the profile is served once and read again, never kept that way.
  const contractsUnread = frameworksRaw[FRAMEWORKS_ALIAS] === undefined || mapped.awards.count === null
  // Places asked for, or not: the band follows the reads made, never an answer's stray field.
  // The reads made, never an answer's stray field: places and supplier figures follow what was asked.
  const placed = reads.places ? mapped : { ...mapped, supplierCounties: [], supplierPlaces: false }
  const profile = reads.figures ? placed : { ...placed, directSuppliers: null, directShares: null, direct: { ...placed.direct, suppliers: null } }
  const unnamed = profile.identity.name === cui
  if (!extras) return { ...profile, firmsByYear, names: new Map(), supplierYears: [], countyShare: null, partial: true, namesUnread: true, ...(unnamed ? { nameUnread: true as const } : {}) }
  // No budget record: the identity spine's label names the buyer, and only then its CUI.
  const label = unnamed ? extras.names.get(cui) : undefined
  return {
    ...profile,
    firmsByYear,
    identity: label ? { ...profile.identity, name: label } : seap.name ? { ...profile.identity, name: seap.name, nameFromSeap: true } : profile.identity,
    names: extras.names,
    supplierYears: extras.supplierYears,
    countyShare: null,
    // The chart's year in progress and the data's date hang on the cutoff, whichever period the page shows.
    // The switch state unread too: what it gates is said unavailable, and the profile is never kept that way.
    partial: identity.failed || cutoff.failed || fellBack || !reads.known || contractsUnread || seap.failed,
    namesUnread: false,
    ...(unnamed && !label && identity.failed ? { nameUnread: true as const } : {}),
  }
}

/**
 * The period's largest direct purchases, within the profile's period. A
 * period that ends at the cutoff needs it: without it the read fails (and is
 * read again) rather than keep a list that runs past it — it never falls back
 * to a year, so a list is always the period asked for. The largest contracts
 * are the contract awards' list ordered by value (its own band), so no
 * contracts are read here.
 */
export async function fetchProcurementBuyerRecords(cui: string, choice: PeriodChoice, limit: number, signal?: AbortSignal): Promise<BuyerRecords> {
  const latest = homeYear()
  const period = periodOf(choice, latest, needsCutoff(choice, latest) ? await untilAborted(readProcurementCutoff(latest), signal) : null)
  // The analysis's own records of the period, by the value its figures sum (with release 1, the counted value);
  // none read for a year with contract awards only.
  const direct = directPublishedIn(period) ? await readLargestDirect({ authorityCui: cui, ...period.scope }, limit, 'ProcurementBuyerDirect', signal) : []
  // No 13-digit supplier code in the records the page keeps and serialises (root's condition).
  return { direct: direct.map(recordWithoutPersonCode) }
}

/**
 * The direct purchases by category for a profile's period, in a request of
 * their own (owner, 23 November 2026): the API reads them from live rows, and
 * a large buyer's run past its statement timeout. Read once the profile is
 * shown and for its period, so the page neither waits for them nor fails with
 * them, and the band never shows another period's; a failed read is said
 * unavailable, never „no purchases".
 */
export async function fetchProcurementBuyerDirectCategories(cui: string, period: ProfilePeriod, signal?: AbortSignal): Promise<readonly CategoryFigure[]> {
  const fields = buyerDirectCategoryFields(cui, period)
  const variables: Record<string, unknown> = Object.fromEntries(fields.map((field) => [field.alias, field.scope]))
  const operationName = 'ProcurementBuyerDirectCategories'
  const raw = await graphqlQuery<RawBuyerProfile>(procurementBuyerQuery(operationName, fields, false), variables, { operationName, signal })
  if (!answeredEveryLevel(raw, fields)) throw new Error('The direct purchases by category were not answered')
  return categoriesOf(raw, 'direct')
}
