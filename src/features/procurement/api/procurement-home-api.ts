/**
 * Live reads for the procurement front door (`/procurement`). Procurement is
 * live-only: a failure surfaces to the caller, never a fixture.
 *
 * Four reads, each its own query so a failure stays in its band:
 * - the national picture (stats, rankings, counties, series, months), with
 *   party names in a second, bounded request;
 * - the category tree, for both populations;
 * - the year's largest contract awards, from the analytics page's records read;
 * - the newest complete month's largest contract awards, or direct purchases.
 */
import { daSupplierReads } from './procurement-da-release-status'
import { z } from 'zod'
import { readRecords } from './procurement-analytics-api'
import { CA_WINNER_FIELDS, caBuyerSchema, caWinnerSchema } from './graphql/procurement-contract-award-queries'
import { awardsToRead, homeAwardsOf, type AwardParties, type HomeAwards } from '../lib/home-awards'
import { isOlderThanNewest, newestKey, StaleDisclosureError } from '@/lib/disclosure-key'
import { withDeadline } from '@/lib/ssr/deadline-signal'
import { readLargestDirect } from './procurement-direct-records'
import { partyOf } from '../lib/home-party'
import { daSupplierBucketName, isShownDaSupplierBucket, scrubDaSupplierBucket } from '../lib/withheld-party'
import { graphqlQuery } from '@/lib/graphql/graphql-client'
import {
  PROCUREMENT_PARTY_NAMES_QUERY,
  procurementPartyNamesResponseSchema,
} from './graphql/procurement-queries'
import {
  PROCUREMENT_HOME_CONTRACTS_QUERY,
  PROCUREMENT_HOME_JOINT_QUERY,
  PROCUREMENT_HOME_NATIONAL_QUERY,
  procurementHomeCategoriesQuery,
  procurementHomeCategoriesResponseSchema,
  procurementHomeContractsResponseSchema,
  procurementHomeJointResponseSchema,
  procurementHomeNationalResponseSchema,
  type homeBreakdownBlockSchema,
  type homeContractItemSchema,
  type homeSeriesBlockSchema,
  type RawHomeJointTotals,
  type RawProcurementHomeNational,
} from './graphql/procurement-home-queries'
import {
  CPV_DRILL,
  READER_CATEGORIES,
  completeContracts,
  cpvLeaves,
  cpvScope,
  groupContracts,
  readerCategories,
  type CategoryFigure,
  type ContractRow,
  type CpvBucket,
} from '../lib/home-categories'
import { FRAMEWORKS_SCOPE } from '../lib/analytics-model'
import {
  DIRECT_COMPARABLE_FROM,
  cutoffMonth,
  tidyName,
  tidyTitle,
  truncatePartYear,
  type CountyFigure,
  type MonthPoint,
  type NationalRead,
  type Ranking,
  type RecentRecord,
  type YearPoint,
} from '../lib/home-model'

type RawBreakdown = z.infer<typeof homeBreakdownBlockSchema>
type RawBucket = NonNullable<RawBreakdown['buckets']>[number]
type RawSeries = z.infer<typeof homeSeriesBlockSchema>

/** Contract awards only: framework agreements are ceilings, counted apart. */
const AWARDS = { grain: 'contract', recordKind: 'contract_award' } as const
const DIRECT = { grain: 'direct_acquisition' } as const

/** The value-model states whose money is comparable across records. */
export const ACCEPTED_VALUE_STATES = ['official_exact', 'official_ron_equivalent', 'cross_source_exact', 'official_document_recovered']

function first<T>(blocks: readonly T[] | undefined): T | undefined {
  return blocks?.[0]
}

function seriesValue(blocks: readonly RawSeries[], bucket: string): number | null {
  return first(blocks)?.points?.find((point) => point.bucket === bucket)?.value ?? null
}

function topKeys(blocks: readonly RawBreakdown[]): readonly string[] {
  return (first(blocks)?.buckets ?? []).flatMap((bucket) => (bucket.kind === 'top' && bucket.key ? [bucket.key] : []))
}

// ────────────────────────────────────────────────────────────── names ──

/**
 * Names for the CUIs the rankings return, from the identity spine, in one
 * request. Only a `named` label is used: a placeholder carries the CUI as its
 * name, and a row with no name shows its CUI.
 */
async function loadPartyNames(
  authorityCuis: readonly string[],
  supplierCuis: readonly string[],
  signal?: AbortSignal,
  disclosureSeen?: string | null,
): Promise<ReadonlyMap<string, string>> {
  const authorities = [...new Set(authorityCuis)]
  const suppliers = [...new Set(supplierCuis)]
  const names = new Map<string, string>()
  if (authorities.length === 0 && suppliers.length === 0) return names
  const raw = await graphqlQuery<unknown>(
    PROCUREMENT_PARTY_NAMES_QUERY,
    {
      authorityCuis: authorities,
      supplierCuis: suppliers,
      includeAuthorities: authorities.length > 0,
      includeSuppliers: suppliers.length > 0,
    },
    { operationName: 'ProcurementPartyNames', signal, disclosureSeen },
  )
  const parsed = procurementPartyNamesResponseSchema.parse(raw)
  // Positional: the server answers each requested CUI in order.
  const keep = (kind: string, sent: readonly string[], labels: readonly { readonly canonicalName: string | null; readonly status: string }[] | undefined) =>
    labels?.forEach((label, index) => {
      const cui = sent[index]
      if (cui && label.status === 'named' && label.canonicalName) names.set(`${kind}:${cui}`, tidyName(label.canonicalName))
    })
  keep('authority', authorities, parsed.authorities)
  keep('supplier', suppliers, parsed.suppliers)
  return names
}

// ──────────────────────────────────────────────── the national picture ──

function ranking(blocks: readonly RawBreakdown[], label: (key: string, bucket: RawBucket) => string): Ranking {
  const block = first(blocks)
  return {
    rankedBy: block?.rankedBy === 'value' ? 'value' : 'count',
    rows: (block?.buckets ?? [])
      .filter((bucket) => bucket.kind === 'top' && bucket.key !== null)
      .map((bucket) => ({
        key: bucket.key ?? '',
        label: label(bucket.key ?? '', bucket),
        count: bucket.recordCount ?? 0,
        value: bucket.valueSum,
        share: bucket.shareOfScope,
        displayKind: bucket.displayKind ?? null,
        displayName: bucket.displayName ?? null,
      })),
  }
}

function counties(blocks: readonly RawBreakdown[]): readonly CountyFigure[] {
  return (first(blocks)?.buckets ?? []).flatMap((bucket) =>
    bucket.kind === 'top' && bucket.key ? [{ code: bucket.key, value: bucket.valueSum, count: bucket.recordCount ?? 0 }] : [],
  )
}

function years(value: readonly RawSeries[], count: readonly RawSeries[]): readonly YearPoint[] {
  const counts = new Map((first(count)?.points ?? []).map((point) => [point.bucket, point.value]))
  return (first(value)?.points ?? [])
    .map((point) => ({ year: Number(point.bucket), value: point.value, count: counts.get(point.bucket) ?? null }))
    .filter((point) => Number.isInteger(point.year))
    .sort((a, b) => a.year - b.year)
}

function months(blocks: readonly RawSeries[]): readonly MonthPoint[] {
  return (first(blocks)?.points ?? [])
    .filter((point) => /^\d{4}-\d{2}$/.test(point.bucket))
    .map((point) => ({ month: point.bucket, count: point.value ?? 0 }))
    .sort((a, b) => a.month.localeCompare(b.month))
}

/** Contract-award money won jointly, and all the awards' money it is a share of. */
export interface JointShare {
  readonly joint: number
  readonly total: number
}

/** The roads category of the reader's categories: its prefixes' joint share is said beside the national one. */
const ROADS = READER_CATEGORIES.find((category) => category.key === 'drumuri')

/** The share's requests (PROC-006): the year's awarded ordinary and call-off contract money, nationally and per roads prefix. */
export function jointTotalsRequests(year: number) {
  const filters = { procurementKinds: ['contract_award'], contractKinds: ['ordinary', 'call_off'], from: `${year}-01-01`, to: `${year}-12-31` }
  return [
    { id: 'national', filters, valueKinds: ['awarded'] },
    ...(ROADS?.prefixes ?? []).map((prefix, index) => ({ id: `roads${index}`, filters: { ...filters, cpvPrefix: prefix }, valueKinds: ['awarded'] })),
  ]
}

/**
 * One request's joint share from totals (PROC-006, procurement-da-api, 29 November 2026): the awarded money's
 * `joint_win` disclosure over its awarded total. The disclosure is listed only when some money was won jointly, so its
 * absence is a zero; it already sits inside the total, and disclosures are never added up. Null when the request has no
 * answer or no awarded total.
 */
export function jointShareFromTotals(answers: RawHomeJointTotals, id: string): JointShare | null {
  const answer = answers?.find((entry) => entry.id === id)
  const total = answer?.totals.find((figure) => figure.valueKind === 'awarded')?.sumLei
  if (!answer || total === null || total === undefined) return null
  const joint = answer.disclosures.find((entry) => entry.key === 'joint_win' && entry.valueKind === 'awarded')
  if (joint && joint.valueLei === null) return null
  return { joint: joint?.valueLei ?? 0, total }
}

/** The roads category's share: every prefix's, summed; a prefix without an answer leaves it unknown. */
function roadsShare(answers: RawHomeJointTotals): JointShare | null {
  const shares = (ROADS?.prefixes ?? []).map((_, index) => jointShareFromTotals(answers, `roads${index}`))
  if (shares.length === 0 || !shares.every((share) => share !== null)) return null
  const sum = shares.reduce<JointShare>((acc, share) => ({ joint: acc.joint + share.joint, total: acc.total + share.total }), { joint: 0, total: 0 })
  return sum.total > 0 ? sum : null
}

function consortium(answers: RawHomeJointTotals): NationalRead['consortium'] {
  const share = jointShareFromTotals(answers, 'national')
  return share && share.total > 0 ? share : null
}

export function mapProcurementHomeNational(raw: RawProcurementHomeNational, year: number, names: ReadonlyMap<string, string>, joint: RawHomeJointTotals = null): NationalRead {
  const bucket = String(year)
  const party = (kind: 'authority' | 'supplier') => (cui: string) => names.get(`${kind}:${cui}`) ?? cui
  const stats = (block: RawProcurementHomeNational['awards']) => first(block.blocks)
  const awards = stats(raw.awards)
  const direct = stats(raw.direct)
  const directCutoff = cutoffMonth(months(raw.directMonthCount), year)
  const monthValues = new Map((first(raw.directMonthValue)?.points ?? []).map((point) => [point.bucket, point.value]))
  const directMonths = months(raw.directMonthCount).map((point) => ({ month: point.month, count: point.count, value: monthValues.get(point.month) ?? null }))
  return {
    year,
    contract: {
      count: awards?.recordCount ?? null,
      valued: awards?.withValueCount ?? null,
      value: awards?.valueAwardedSum ?? null,
      buyers: seriesValue(raw.awardsBuyerCount, bucket),
      suppliers: seriesValue(raw.awardsSellerCount, bucket),
    },
    frameworks: stats(raw.frameworks)?.recordCount ?? null,
    direct: {
      count: direct?.recordCount ?? null,
      valued: direct?.withValueCount ?? null,
      value: direct?.valueAwardedSum ?? null,
      buyers: seriesValue(raw.directBuyerCount, bucket),
      suppliers: raw.directSellerCount ? seriesValue(raw.directSellerCount, bucket) : null,
    },
    buyers: { contract: ranking(raw.awardsBuyers, party('authority')), direct: ranking(raw.directBuyers, party('authority')) },
    // D6: an unclassified supplier's CUI never enters the read the page keeps and serialises.
    // DA-009: a supplier is said as the API serves it on its bucket, never by the registry's labels.
    directSellers: raw.directSellers
      ? ranking(
          raw.directSellers.map((block) => ({ ...block, buckets: block.buckets?.map(scrubDaSupplierBucket) ?? null })),
          (key, bucket) => (isShownDaSupplierBucket(bucket) ? daSupplierBucketName(bucket) : key),
        )
      : null,
    procedures: ranking(raw.procedures, (key) => key),
    counties: { contract: counties(raw.awardsCounties), direct: counties(raw.directCounties) },
    directYears: truncatePartYear(years(raw.directYearValue, raw.directYearCount), directMonths, year + 1, directCutoff),
    cutoff: {
      contract: cutoffMonth(months(raw.awardsMonthCount), year),
      direct: directCutoff,
    },
    consortium: consortium(joint),
    roadsConsortium: roadsShare(joint),
  }
}

/** How long the share's totals may take: past it, the share goes unsaid and the national figures stand. */
const JOINT_DEADLINE_MS = 2_500

/** The share's totals, read beside the national picture: any failure leaves only the share unsaid (null). */
async function readJointTotals(year: number, signal?: AbortSignal): Promise<RawHomeJointTotals> {
  try {
    // A deadline of its own (warm, it answers in about 150 ms): a slow totals read never holds the national figures.
    const raw = await graphqlQuery<unknown>(PROCUREMENT_HOME_JOINT_QUERY, { joint: jointTotalsRequests(year) }, { operationName: 'ProcurementHomeJoint', signal: withDeadline(signal, JOINT_DEADLINE_MS) })
    return procurementHomeJointResponseSchema.parse(raw).joint
  } catch {
    return null
  }
}

export async function fetchProcurementHomeNational(year: number, signal?: AbortSignal): Promise<NationalRead> {
  // Started at once, side by side with the national picture; it never rejects.
  const jointRead = readJointTotals(year, signal)
  const raw = procurementHomeNationalResponseSchema.parse(
    await graphqlQuery<unknown>(
      PROCUREMENT_HOME_NATIONAL_QUERY,
      {
        awards: { ...AWARDS, year },
        frameworks: { ...FRAMEWORKS_SCOPE, year },
        direct: { ...DIRECT, year },
        directYears: { ...DIRECT, from: `${DIRECT_COMPARABLE_FROM}-01`, to: `${year + 1}-12` },
        awardsMonths: { ...AWARDS, from: `${year}-01`, to: `${year + 1}-12` },
        directMonths: { ...DIRECT, from: `${year}-01`, to: `${year + 1}-12` },
        // Fail-closed: unread switches ask nothing the D6 window refuses (a refused field fails the whole request).
        withDirectSuppliers: (await daSupplierReads()).figures,
      },
      { operationName: 'ProcurementHomeNational', signal },
    ),
  )
  // D6: the names lookup sends the rankings' codes; none is sent once a newer publication has been seen since they were read.
  const seenWithRanking = newestKey()
  // The share's totals land before the last guard, so waiting on them never widens the window after it.
  const joint = await jointRead
  // D6: a newer publication seen while the totals ran: the rankings are of before, and this read is not kept.
  if (isOlderThanNewest(seenWithRanking)) throw new StaleDisclosureError(seenWithRanking)
  const names = await loadPartyNames(
    [...topKeys(raw.awardsBuyers), ...topKeys(raw.directBuyers)],
    // DA-009: no supplier is looked up — a DA supplier bucket carries its own gated name.
    [],
    signal,
    seenWithRanking,
  )
  return mapProcurementHomeNational(raw, year, names, joint)
}

// ─────────────────────────────────────────────────── the category tree ──

export interface HomeCategoriesRead {
  readonly contract: readonly CategoryFigure[]
  readonly direct: readonly CategoryFigure[]
}


function cpvBuckets(blocks: readonly RawBreakdown[] | undefined): readonly CpvBucket[] {
  return (first(blocks)?.buckets ?? []).map((bucket) => ({ key: bucket.key, kind: bucket.kind, count: bucket.recordCount ?? 0, value: bucket.valueSum }))
}

export function mapProcurementHomeCategories(raw: Readonly<Record<string, readonly RawBreakdown[]>>): HomeCategoriesRead {
  const tree = (grain: 'awards' | 'direct') => {
    const refinements = new Map(CPV_DRILL.map((drill) => [drill.key, cpvBuckets(raw[`${grain}_${drill.key}`])]))
    const { leaves, unknown } = cpvLeaves(cpvBuckets(raw[`${grain}Divisions`]), refinements)
    return readerCategories(leaves, unknown)
  }
  return { contract: tree('awards'), direct: tree('direct') }
}

export async function fetchProcurementHomeCategories(year: number, signal?: AbortSignal): Promise<HomeCategoriesRead> {
  const scopes = { awards: { ...AWARDS, year }, direct: { ...DIRECT, year } }
  const variables: Record<string, unknown> = {}
  for (const grain of ['awards', 'direct'] as const) {
    variables[`${grain}Divisions`] = scopes[grain]
    for (const drill of CPV_DRILL) variables[`${grain}_${drill.key}`] = { ...scopes[grain], ...cpvScope(drill.parent) }
  }
  const raw = procurementHomeCategoriesResponseSchema.parse(
    await graphqlQuery<unknown>(procurementHomeCategoriesQuery(), variables, { operationName: 'ProcurementHomeCategories', signal }),
  )
  return mapProcurementHomeCategories(raw)
}

// ─────────────────────────────────────────────────────────── records ──

export { daSupplierOf, partyOf } from '../lib/home-party'

export function acceptedValue(value: { readonly valueAccepted: boolean; readonly valueRonComparable: string | null }): number | null {
  if (!value.valueAccepted || value.valueRonComparable === null) return null
  const parsed = Number(value.valueRonComparable)
  return Number.isFinite(parsed) ? parsed : null
}

function contractRows(items: readonly z.infer<typeof homeContractItemSchema>[]): readonly ContractRow[] {
  return items.flatMap((item) => {
    const value = acceptedValue(item.value)
    return value === null
      ? []
      : [
          {
            id: item.id,
            contractNo: item.contractNo,
            date: item.contractDate,
            title: tidyTitle(item.title),
            cpvCode: item.cpvCode,
            buyer: partyOf(item.authority),
            supplier: partyOf(item.supplier),
            value,
          },
        ]
  })
}

/** A consortium is a row per member (and some awards come twice): rows read per contract shown, per page. */
const ROWS_PER_CONTRACT = 6
/** Pages read at most before settling for the contracts found whole. */
const MAX_CONTRACT_PAGES = 3

/**
 * The largest contract awards the filter selects, one row per contract with
 * every winner named. Rows come sorted by value, and a consortium's rows share
 * one value, so the contracts at a full page's last value may have members on
 * the next page: pages are read until `limit` contracts are whole. Past the
 * last page read it settles for fewer, and fails rather than claim none.
 */
export async function fetchGroupedContracts(filter: Record<string, unknown>, limit: number, operationName: string, signal?: AbortSignal): Promise<readonly RecentRecord[]> {
  const rowsPerPage = limit * ROWS_PER_CONTRACT
  const rows: ContractRow[] = []
  for (let page = 1; page <= MAX_CONTRACT_PAGES; page += 1) {
    const raw = procurementHomeContractsResponseSchema.parse(
      await graphqlQuery<unknown>(PROCUREMENT_HOME_CONTRACTS_QUERY, { filter, page, rows: rowsPerPage }, { operationName, signal, legacy: true }),
    )
    const items = raw.procurementContracts.items
    rows.push(...contractRows(items))
    const pageFull = items.length === rowsPerPage
    const last = items[items.length - 1]
    const lastValue = last ? acceptedValue(last.value) : null
    const whole = completeContracts(groupContracts(rows), pageFull, lastValue)
    if (whole.length >= limit || !pageFull) return whole.slice(0, limit)
    if (page === MAX_CONTRACT_PAGES && whole.length > 0) return whole
  }
  throw new Error(`${operationName}: no contract is whole after ${MAX_CONTRACT_PAGES} pages`)
}

/**
 * The largest direct purchases finalized in one month, from the analysis's
 * own records (`procurement-direct-records.ts`): ranked by the value its
 * figures sum, and dated by finalization, as the analysis dates them.
 */
export async function fetchProcurementHomeRecentDirect(month: string, limit: number, signal?: AbortSignal): Promise<readonly RecentRecord[]> {
  // The analysis's records of the month, by the value its figures sum (with release 1, the counted value).
  return readLargestDirect({ from: month, to: month }, limit, 'ProcurementHomeRecentDirect', signal)
}

// ──────────────────────────────────────────────────── contract awards ──

/** Contract awards, as the analytics page's „Contracte" tab scopes them: framework agreements apart. */
const AWARD_RECORDS = { grain: 'contract', recordKind: 'contract_award' } as const

const awardPartiesSchema = z.record(
  z.string(),
  z.object({ record: z.object({ recordId: z.string(), winnerCount: z.number(), winners: z.array(caWinnerSchema), buyer: caBuyerSchema.nullable().optional() }) }),
)

/** One request for every award asked, an alias each (the API takes up to 50 aliases and 500 fields: 8 awards ask about 100). */
export function awardPartiesQuery(count: number): string {
  const variables = Array.from({ length: count }, (_, index) => `$r${index}: ID!`).join(', ')
  const fields = Array.from(
    { length: count },
    (_, index) => `a${index}: procurementContractAward(recordId: $r${index}) { record { recordId winnerCount winners { ${CA_WINNER_FIELDS} } buyer { fiscalCode displayKind name } } }`,
  ).join(' ')
  return `query ProcurementHomeAwardParties(${variables}) { ${fields} }`
}

/** A deadline's abort (`withDeadline`), not a caller giving up. */
function isDeadline(reason: unknown): boolean {
  return reason instanceof DOMException && reason.name === 'TimeoutError'
}

/** How long the winners may take (warm, about 0.2 s on dev): past it the list stands without them. */
export const AWARD_PARTIES_DEADLINE_MS = 1_500

/**
 * The awards' own parties (the contract-award page's read), for the rows the
 * list names no winner on. Best effort, under a deadline of its own: a slow
 * or failed read, or one award it cannot answer, leaves those rows without
 * winners, never the list without rows. Only the caller's own abort fails it.
 */
async function readAwardParties(ids: readonly string[], signal?: AbortSignal): Promise<ReadonlyMap<string, AwardParties>> {
  const parties = new Map<string, AwardParties>()
  if (ids.length === 0) return parties
  try {
    const variables = Object.fromEntries(ids.map((id, index) => [`r${index}`, id]))
    const raw = awardPartiesSchema.parse(
      await graphqlQuery<unknown>(awardPartiesQuery(ids.length), variables, { operationName: 'ProcurementHomeAwardParties', signal: withDeadline(signal, AWARD_PARTIES_DEADLINE_MS) }),
    )
    ids.forEach((id, index) => {
      const record = raw[`a${index}`]?.record
      if (record) parties.set(id, { winnerCount: record.winnerCount, winners: record.winners, buyer: record.buyer ?? null })
    })
  } catch (error) {
    // The caller gave up: nothing to say. Otherwise — a failure, this read's deadline or the caller's own (the server
    // render's) — the rows stand without the winners the list does not name.
    if (signal?.aborted && !isDeadline(signal.reason)) throw error
  }
  return parties
}

/**
 * The largest contract awards of some months, from the analytics page's
 * records read (its value-order fallback, its details link, its deadline),
 * with the winners the list does not name from each award's own read.
 */
export async function fetchProcurementHomeAwards(months: { readonly from: string; readonly to: string }, limit: number, signal?: AbortSignal): Promise<HomeAwards> {
  const records = await readRecords({ ...AWARD_RECORDS, from: months.from, to: months.to }, null, 'value_desc', 1, signal ?? new AbortController().signal, null, limit)
  return homeAwardsOf(records, await readAwardParties(awardsToRead(records), signal))
}
