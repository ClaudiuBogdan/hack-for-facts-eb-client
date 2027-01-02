import { daSupplierReads } from './procurement-da-release-status'
import { scopeEchoWithholds } from '../lib/scope-echo'
import { newestKey } from '@/lib/disclosure-key'
import { readLargestDirect } from './procurement-direct-records'
import { fetchPrivateCompanyProfile } from '@/features/private-companies/api/private-company-api'
import { displayCompanyName } from '@/features/private-companies/lib/company-profile-model'
import { graphqlQuery } from '@/lib/graphql/graphql-client'
import { withDeadline } from '@/lib/ssr/deadline-signal'
import { SIDE_READ_DEADLINE_MS, sideRead } from '@/lib/ssr/side-read'
import type { PrivateCompanyProfile } from '@/schemas/private-company'
import {
  buyerBreakdownSchema,
  buyerLabelsSchema,
  buyerSeriesSchema,
  buyerStatsSchema,
  procurementBuyerQuery,
  type BuyerField,
  type RawBuyerBreakdown,
  type RawBuyerSeries,
  type RawBuyerStats,
} from './graphql/procurement-buyer-queries'
import { SUPPLIER_DAYS_PER_REQUEST, SUPPLIER_NAMES_QUERY, supplierDirectNameSchema, supplierDirectNamesQuery } from './graphql/procurement-supplier-queries'
import { CUTOFF_UNREAD, readCutoffOutcome, readProcurementCutoff, untilAborted } from './procurement-cutoff'
import { PARTY_YEARS_DEADLINE_MS, partyYearFields, partyYearsOf } from './procurement-party-years'
import { partyOf } from './procurement-home-api'
import { isPersonCode } from '../lib/buyer-links'
import { buyerName } from '../lib/buyer-model'
import { levelCpvLeaves, readerCategories, type CpvBucket } from '../lib/home-categories'
import { DIRECT_COMPARABLE_FROM, homeYear, truncatePartYear, type RecentRecord, type YearPoint } from '../lib/home-model'
import type { CountyFigureRow, PartyYears } from '../lib/profile-model'
import { RECENT, needsCutoff, periodOf, profilePeriodOf, throughMonth, type Cutoff, type Period, type PeriodChoice } from '../lib/profile-period'
import type { ClientRanking, ClientWeight, GrainFigures, SupplierNamed, SupplierProfile } from '../lib/supplier-model'
import { markDaSupplierNamed } from '@/lib/da-supplier-name-mark'

/** Records „Cele mai mari" lists of the period's direct purchases. */
export const SUPPLIER_LARGEST_RECORDS = 8

/** In chunks of `size`: the API's caps on one request. */
export function chunks<T>(items: readonly T[], size: number): T[][] {
  const out: T[][] = []
  for (let start = 0; start < items.length; start += size) out.push(items.slice(start, start + size))
  return out
}

/**
 * One firm's page as a supplier of direct purchases, read as the buyer page
 * is: requests side by side (the API resolves one request's fields one after
 * another) and follow-ups on the first answers. Its contract awards are read
 * apart, in the browser only (`procurement-supplier-awards.ts`, PROC-KB0Z
 * step 1): this read carries none.
 *
 * 1. Side by side: the keys (the period's clients), the figures (the period's
 *    purchases, buyers' counties, the months since 2018, the top clients since
 *    2018), the CPV levels, the institutions per year since 2018 (once the
 *    cutoff says where the year in progress ends) and the company registry's
 *    record. The last twelve
 *    months and the year in progress first wait for SEAP's cutoff month (kept
 *    for every firm), which bounds their reads; the registry does not wait.
 * 2. On the clients: what the firm was to its largest direct-purchase clients
 *    (their own totals, and who led them).
 * 3. On the top clients since 2018: their years.
 * 4. On the clients and the top clients: the names.
 *
 * A follow-up, the registry or the cutoff that fails leaves the page
 * `partial` (served once, never kept) — as does the last twelve months
 * falling back to the last complete year for want of a cutoff — rather than
 * failing it; a reader who left fails it, and no read — shared or not — holds
 * a reader past their signal.
 */

const DIRECT = { grain: 'direct_acquisition' } as const
/** The CPV levels read flat for the reader's categories, coarsest first: each alias ends with its level. */
const CPV_LEVELS = [
  ['Divisions', 'cpvDivision'],
  ['Groups', 'cpvGroup'],
  ['Classes', 'cpvClass'],
  ['Categories', 'cpvCategory'],
] as const
/** Top direct-purchase clients since 2018 in the years matrix. */
const SPAN_CLIENTS = 8
/** Direct-purchase clients whose own totals the page reads, for the firm's weight in them. */
const WEIGHED_CLIENTS = 5
/** The company registry's `CUI` takes at most ten digits; a longer identifier has no record to read. */
const REGISTRY_CUI = /^\d{1,10}$/

type Raw = Readonly<Record<string, unknown>>

// ─────────────────────────────────────────────────────────── helpers ──

function topBuckets(raw: RawBuyerBreakdown | undefined) {
  return (raw?.[0]?.buckets ?? []).flatMap((bucket) => (bucket.kind === 'top' && bucket.key ? [{ ...bucket, key: bucket.key }] : []))
}

function ranking(raw: RawBuyerBreakdown | undefined): ClientRanking {
  return {
    rankedBy: raw?.[0]?.rankedBy === 'value' ? 'value' : 'count',
    rows: topBuckets(raw).map((bucket) => ({ cui: bucket.key, count: bucket.recordCount ?? 0, value: bucket.valueSum, share: bucket.shareOfScope })),
  }
}

function figures(stats: RawBuyerStats | undefined): GrainFigures {
  const block = stats?.blocks[0]
  return { count: block?.recordCount ?? null, valued: block?.withValueCount ?? null, value: block?.valueAwardedSum ?? null }
}

function pointsOf(series: RawBuyerSeries | undefined): ReadonlyMap<string, number | null> {
  return new Map((series?.[0]?.points ?? []).map((point) => [point.bucket, point.value]))
}

function cpvBuckets(raw: RawBuyerBreakdown | undefined): readonly CpvBucket[] {
  return (raw?.[0]?.buckets ?? []).map((bucket) => ({ key: bucket.key, kind: bucket.kind, count: bucket.recordCount ?? 0, value: bucket.valueSum, valued: bucket.withValueCount ?? null }))
}

function countyRows(raw: RawBuyerBreakdown | undefined): CountyFigureRow[] {
  return topBuckets(raw).map((bucket) => ({ code: bucket.key, count: bucket.recordCount ?? 0, value: bucket.valueSum, share: bucket.shareOfScope }))
}

function analysis(operationName: string, fields: readonly BuyerField[], signal?: AbortSignal): Promise<Raw> {
  const variables: Record<string, unknown> = Object.fromEntries(fields.map((field) => [field.alias, field.scope]))
  return graphqlQuery<Raw>(procurementBuyerQuery(operationName, fields, false), variables, { operationName, signal })
}

/** The buyers' codes a lookup may send: never a person's. */
const institutionCodes = (codes: readonly string[]): readonly string[] => codes.filter((code) => !isPersonCode(code))

// ─────────────────────────────────────────────────────── the fields ──
// Grouped by what each answer starts: the year's clients (the weights, the
// names) go alone; the top clients since 2018 (their years) ride with the
// figures and the months; the CPV levels start nothing.

/** The year's clients: they start the weights and the names. */
export function supplierKeyFields(cui: string, period: Period): BuyerField[] {
  const own = { supplierCui: cui, ...period.scope }
  return [
    { alias: 'directClients', kind: 'breakdown', scope: { ...own, ...DIRECT }, args: 'dimension: authority, topN: 10, rankBy: value' },
  ]
}

/** The top direct-purchase clients since 2018: they start the years matrix. */
export function supplierSpanFields(cui: string, latest: number): BuyerField[] {
  return [
    {
      alias: 'spanClients',
      kind: 'breakdown',
      scope: { supplierCui: cui, ...DIRECT, from: `${DIRECT_COMPARABLE_FROM}-01`, to: `${latest}-12` },
      args: `dimension: authority, topN: ${SPAN_CLIENTS}, rankBy: value`,
    },
  ]
}

/** The period's direct purchases and their buyers' counties. */
export function supplierFigureFields(cui: string, period: Period): BuyerField[] {
  const own = { supplierCui: cui }
  const inPeriod = { ...own, ...period.scope }
  return [
    // The echo tells a withheld code (PROC-DG0B): its figures are empty, as a cleared firm's with no direct purchase.
    { alias: 'direct', kind: 'stats', scope: { ...inPeriod, ...DIRECT }, withScope: true },
    ...(period.before ? [{ alias: 'directPrev', kind: 'stats' as const, scope: { ...own, ...period.before, ...DIRECT } }] : []),
    // The institutions: a year's distinct count; over the last twelve months (two calendar years, whose counts do not add up) the ranking's, cut at a hundred.
    period.kind === 'recent'
      ? { alias: 'directBuyers', kind: 'breakdown' as const, scope: { ...inPeriod, ...DIRECT }, args: `dimension: authority, topN: ${CLIENTS_COUNTED}, rankBy: count` }
      : { alias: 'directBuyers', kind: 'series' as const, scope: { ...inPeriod, ...DIRECT }, args: 'bucket: year, measure: distinctAuthorities' },
    { alias: 'counties', kind: 'breakdown', scope: { ...inPeriod, ...DIRECT }, args: 'dimension: buyerCounty, topN: 42, rankBy: value' },
  ]
}

/**
 * The direct purchases per month since 2018 through the year in progress:
 * the years and the year in progress's months both come from them (the sums
 * are additive), two reads instead of four.
 */
export function supplierMonthFields(cui: string, latest: number): BuyerField[] {
  const scope = { supplierCui: cui, ...DIRECT, from: `${DIRECT_COMPARABLE_FROM}-01`, to: `${latest + 1}-12` }
  return [
    { alias: 'directMonthsValue', kind: 'series', scope, args: 'bucket: month, measure: valueAwardedSum' },
    { alias: 'directMonthsCount', kind: 'series', scope, args: 'bucket: month, measure: recordCount' },
  ]
}

/**
 * The distinct institutions that bought directly from the firm, per calendar year since 2018. The year in progress stops
 * at `partThrough` (SEAP's cutoff month): a distinct count cannot be cut after the read. Without a cutoff, complete years only.
 */
export function supplierBuyerYearFields(cui: string, latest: number, partThrough: string | null): BuyerField[] {
  return partyYearFields({ alias: 'buyersByYear', scope: { supplierCui: cui }, measure: 'distinctAuthorities', latest, partThrough })
}

/** The direct purchases' CPV levels, read flat for the reader's categories (`direct…`). */
export function supplierCategoryFields(cui: string, period: Period): BuyerField[] {
  return CPV_LEVELS.map(([level, dimension]) => ({
    alias: `direct${level}`,
    kind: 'breakdown',
    scope: { supplierCui: cui, ...period.scope, ...DIRECT },
    args: `dimension: ${dimension}, topN: 100, rankBy: value`,
  }))
}

function spanFields(cui: string, latest: number, clients: readonly string[]): BuyerField[] {
  return clients.map((client, index) => ({
    alias: `s${index}`,
    kind: 'series',
    scope: { supplierCui: cui, authorityCui: client, ...DIRECT, from: `${DIRECT_COMPARABLE_FROM}-01`, to: `${latest}-12` },
    args: 'bucket: year, measure: valueAwardedSum',
  }))
}

/**
 * Each client's year, and whether the firm was its largest direct supplier —
 * a supplier ranking, so not read while D6 is enforced and the release is off
 * (the API refuses it): the page then says only the firm's share.
 */
function weightFields(period: Period, clients: readonly string[], rankSuppliers: boolean): BuyerField[] {
  return clients.flatMap((client, index): BuyerField[] => [
    { alias: `w${index}`, kind: 'stats', scope: { authorityCui: client, ...period.scope, ...DIRECT } },
    ...(rankSuppliers ? [{ alias: `f${index}`, kind: 'breakdown' as const, scope: { authorityCui: client, ...period.scope, ...DIRECT }, args: 'dimension: supplier, topN: 1, rankBy: value' }] : []),
  ])
}

/** The names the release gives the firm's own direct purchases from institutions the spine cannot name, in requests of forty. */
async function readDirectNames(cui: string, buyers: readonly string[], signal?: AbortSignal, disclosureSeen?: string | null): Promise<ReadonlyMap<string, string>> {
  const answers = await Promise.all(
    chunks(buyers, SUPPLIER_DAYS_PER_REQUEST).map(async (batch) => {
      const variables = Object.fromEntries(batch.map((buyer, index) => [`n${index}`, { supplierFiscalCode: cui, buyerFiscalCode: buyer }]))
      const raw = await graphqlQuery<Raw>(supplierDirectNamesQuery(batch.length), variables, { operationName: 'ProcurementSupplierDirectNames', signal, disclosureSeen })
      return batch.map((buyer, index) => [buyer, supplierDirectNameSchema.parse(raw[`n${index}`]).items[0]?.buyer] as const)
    }),
  )
  return new Map(answers.flat().flatMap(([buyer, served]) => (served?.name?.trim() ? [[buyer, partyOf({ cui: served.fiscalCode, name: served.name, displayName: null }).name] as const] : [])))
}

// ─────────────────────────────────────────────────────── the mapping ──

/** Everything a profile is read from; a follow-up that failed is null. */
export interface SupplierReads {
  /** The keys, the figures (with the months and the span) and the CPV levels, merged. */
  readonly raw: Raw
  /** The spine's labels, positional over `cuis`, and the names on the firm's direct purchases for the rest. */
  readonly names: { readonly cuis: readonly string[]; readonly raw: Raw | null; readonly fallback: ReadonlyMap<string, string> }
  /** The top clients since 2018 and their years (`s0`, `s1`, …). */
  readonly span: { readonly clients: readonly string[]; readonly raw: Raw | null }
  readonly weights: { readonly clients: readonly string[]; readonly raw: Raw | null }
  /** The institutions per year (`buyersByYear`); null when the read failed. */
  readonly buyerYears: Raw | null
  /** The registry's record: `null` for a firm it does not hold, `undefined` when the read failed. */
  readonly registry: PrivateCompanyProfile | null | undefined
  readonly cutoff: Cutoff
  /** The cutoff could not be read: the chart's year in progress is then unbounded, and the last twelve months cannot be told. */
  readonly cutoffFailed: boolean
}

/** A sum over the months present; null when none is. */
function sumOf(values: readonly (number | null | undefined)[]): number | null {
  const present = values.filter((value): value is number => value !== null && value !== undefined)
  return present.length > 0 ? present.reduce((sum, value) => sum + value, 0) : null
}

/** The API's ranking holds a hundred rows at most: the institutions of the last twelve months are counted through it. */
const CLIENTS_COUNTED = 100

/** The institutions the period's direct purchases came from: a year's distinct count, or the last twelve months' ranking (a floor past a hundred). */
function clientsOf(raw: unknown, period: Period): { readonly clients: number | null; readonly clientsAtLeast: boolean } {
  if (period.kind === 'recent') {
    const blocks = buyerBreakdownSchema.parse(raw ?? [])
    // The ranking's „other" bucket holds the records of the institutions it does not list: any, and the count is a floor.
    const beyond = (blocks[0]?.buckets ?? []).some((bucket) => bucket.kind === 'other' && (bucket.recordCount ?? 0) > 0)
    return { clients: topBuckets(blocks).length, clientsAtLeast: beyond }
  }
  return { clients: pointsOf(buyerSeriesSchema.parse(raw ?? [])).get(String(period.year)) ?? null, clientsAtLeast: false }
}

/**
 * Whether the profile shows the firm's direct purchases. Its name then stands
 * beside them, so the render is kept by no cache (root ruling 2026-11-22 under
 * 22a47bb2), wherever the name came from (the registry, a record, the spine).
 */
export function showsDirectPurchases(profile: { readonly directYears: readonly unknown[]; readonly directClients: { readonly rows: readonly unknown[] } }): boolean {
  return profile.directYears.length > 0 || profile.directClients.rows.length > 0
}

/** The names the spine's labels give: positional, in the order they were asked for. */
function labelNames({ cuis, raw }: { readonly cuis: readonly string[]; readonly raw: Raw | null }): Map<string, string> {
  const names = new Map<string, string>()
  buyerLabelsSchema.parse(raw?.labels ?? []).forEach((label, index) => {
    const key = cuis[index]
    if (key && label.status === 'named' && label.canonicalName) names.set(key, buyerName(label.canonicalName, null, false))
  })
  return names
}

export function mapSupplierProfile(cui: string, period: Period, latest: number, reads: SupplierReads): SupplierProfile {
  const { raw } = reads
  const part = latest + 1
  const stats = (alias: string) => buyerStatsSchema.parse(raw[alias])
  const series = (alias: string) => buyerSeriesSchema.parse(raw[alias])
  const breakdown = (alias: string) => buyerBreakdownSchema.parse(raw[alias])

  // Names: the spine's labels, positional; the names on the firm's direct purchases where the spine has none.
  const names = labelNames(reads.names)
  for (const [buyer, known] of reads.names.fallback) if (!names.has(buyer)) names.set(buyer, known)
  // The registry's name, as the company page writes it; else the spine's label, else the code.
  const name = reads.registry ? displayCompanyName(reads.registry.legalName) : (names.get(cui) ?? cui)

  // The years and the year in progress, both from the months. The year in
  // progress ends where the page's reads of it end: the earlier cutoff.
  const partThrough = throughMonth(part, reads.cutoff)
  const monthValues = pointsOf(series('directMonthsValue'))
  const monthCounts = pointsOf(series('directMonthsCount'))
  const monthsOf = (year: number) => Array.from({ length: 12 }, (_, index) => `${year}-${String(index + 1).padStart(2, '0')}`)
  const directPoints: YearPoint[] = []
  for (let year = DIRECT_COMPARABLE_FROM; year <= part; year += 1) {
    const months = monthsOf(year)
    if (!months.some((month) => monthValues.has(month) || monthCounts.has(month))) continue
    directPoints.push({ year, value: sumOf(months.map((month) => monthValues.get(month))), count: sumOf(months.map((month) => monthCounts.get(month))) })
  }
  const partMonths = monthsOf(part).map((month) => ({ month, value: monthValues.get(month) ?? null, count: monthCounts.get(month) ?? null }))
  const directYears = truncatePartYear(directPoints, partMonths, part, partThrough)
  const directMonths = [...new Set([...monthValues.keys(), ...monthCounts.keys()])].sort().map((month) => ({ month, value: monthValues.get(month) ?? null, count: monthCounts.get(month) ?? null }))
  const buyersByYear = partyYearsOf(reads.buyerYears, 'buyersByYear')

  const directClients = ranking(breakdown('directClients'))
  if (showsDirectPurchases({ directYears: directPoints, directClients })) markDaSupplierNamed()
  const weights = new Map<string, ClientWeight>()
  const weightRaw = reads.weights.raw
  if (weightRaw) {
    reads.weights.clients.forEach((client, index) => {
      const total = buyerStatsSchema.parse(weightRaw[`w${index}`]).blocks[0]?.valueAwardedSum ?? null
      const first = weightRaw[`f${index}`] !== undefined && topBuckets(buyerBreakdownSchema.parse(weightRaw[`f${index}`]))[0]?.key === cui
      const own = directClients.rows.find((row) => row.cui === client)?.value ?? null
      weights.set(client, { share: total && own !== null ? own / total : null, first })
    })
  }
  const spanRaw = reads.span.raw
  const clientYears: PartyYears[] = spanRaw
    ? reads.span.clients.map((client, index) => {
        const valueOf = pointsOf(buyerSeriesSchema.parse(spanRaw[`s${index}`]))
        const years = Array.from({ length: latest - DIRECT_COMPARABLE_FROM + 1 }, (_, offset) => {
          const year = DIRECT_COMPARABLE_FROM + offset
          return { year, value: valueOf.get(String(year)) ?? null }
        })
        return { cui: client, years, total: years.reduce((sum, point) => sum + (point.value ?? 0), 0) }
      })
    : []

  // Unread, the head's sentence says no category; none is invented for it.
  const categoriesUnread = raw.directDivisions === undefined
  const { leaves, unknown } = categoriesUnread ? { leaves: [], unknown: null } : levelCpvLeaves(CPV_LEVELS.map(([level]) => cpvBuckets(breakdown(`direct${level}`))))

  return {
    cui,
    period: profilePeriodOf(period),
    latest,
    name,
    registry: reads.registry ?? null,
    registryFailed: reads.registry === undefined,
    ...(name === cui && (reads.registry === undefined || !reads.names.raw) ? { nameUnread: true as const } : {}),
    direct: { ...figures(stats('direct')), ...clientsOf(raw.directBuyers, period) },
    directPrev: period.before ? figures(stats('directPrev')) : null,
    directYears,
    directMonths,
    buyersByYear,
    cutoff: partThrough ? { direct: partThrough, contract: partThrough } : reads.cutoff,
    directClients,
    weights,
    clientYears,
    directCategories: readerCategories(leaves, unknown),
    directCounties: countyRows(breakdown('counties')),
    directCountiesRankedBy: breakdown('counties')[0]?.rankedBy === 'value' ? 'value' : 'count',
    names,
    partial:
      reads.registry === undefined ||
      !reads.names.raw ||
      !reads.span.raw ||
      !reads.weights.raw ||
      categoriesUnread ||
      // The chart's year in progress and the data's date hang on it, whichever year the page shows.
      reads.cutoffFailed,
  }
}

// ─────────────────────────────────────────────────────────── the reads ──

/**
 * The firm's page for a period: the reads side by side, the follow-ups on
 * their keys. What the page can do without has a limit of its own on the
 * server (`sideRead`): the registry's record, the names, the weights, the
 * years. `onNaming` is handed the firm's name apart from the profile, for a
 * server render whose keys or figures failed.
 */
export async function fetchProcurementSupplier(cui: string, choice: PeriodChoice, signal?: AbortSignal, onNaming?: (named: Promise<SupplierNamed | null>) => void): Promise<SupplierProfile> {
  const latest = homeYear()
  // Late on the server it has failed: the page describes the last complete year, and the shared read goes on for the next page.
  const cutoffRead = sideRead(() => readCutoffOutcome(latest), signal).then((outcome) => outcome ?? CUTOFF_UNREAD)
  // `undefined` for a failed or late read: the page names the firm by its own records and says nothing of its status. No period: it starts at once.
  // Without the company's public money, which this page never shows and which is the slow part of that read.
  const registryRead = REGISTRY_CUI.test(cui) ? sideRead((limit) => fetchPrivateCompanyProfile(cui, limit, { publicMoney: false }), signal) : Promise.resolve(null)
  // Handled at once: it is awaited only after the cutoff, so a reader who leaves meanwhile would leave its rejection unhandled.
  registryRead.catch(() => undefined)
  // The last twelve months and the year in progress wait for the cutoff, which bounds their reads; a complete year starts at once.
  const period = periodOf(choice, latest, needsCutoff(choice, latest) ? (await cutoffRead).cutoff : null)
  // Three analysis requests: more, smaller ones queue behind each other on the API and come back later (measured 2026-09-28).
  // The year's clients go alone, so the weights they start begin early; the slow span since 2018 rides with the figures.
  const keysRead = analysis('ProcurementSupplierKeys', supplierKeyFields(cui, period), signal)
  const figuresRead = analysis('ProcurementSupplierFigures', [...supplierFigureFields(cui, period), ...supplierMonthFields(cui, latest), ...supplierSpanFields(cui, latest)], signal)
  // One sentence of the head's: late or failed, the page goes out without it, served once and read again.
  const categoriesRead = sideRead((limit) => analysis('ProcurementSupplierCategories', supplierCategoryFields(cui, period), limit), signal)

  // Its own request under its own short deadline, and one the page does without: late, failed or malformed, the profile
  // goes out whole without that chart. It never rejects, so it can neither fail the profile nor hold it to the caller's deadline.
  const buyerYearsRead = cutoffRead
    .then((outcome) => analysis('ProcurementSupplierBuyerYears', supplierBuyerYearFields(cui, latest, throughMonth(latest + 1, outcome.cutoff)), withDeadline(signal, PARTY_YEARS_DEADLINE_MS)))
    .then((raw) => (buyerSeriesSchema.safeParse(raw.buyersByYear ?? []).success ? raw : null))
    .catch(() => null)

  const weightsRead = keysRead.then(async (keys) => {
    const clients = institutionCodes(ranking(buyerBreakdownSchema.parse(keys.directClients)).rows.map((row) => row.cui)).slice(0, WEIGHED_CLIENTS)
    const rankSuppliers = (await daSupplierReads()).figures
    const raw = clients.length > 0 ? await sideRead((limit) => analysis('ProcurementSupplierWeights', weightFields(period, clients, rankSuppliers), limit), signal) : {}
    return { clients, raw: raw ?? null }
  })
  const spanClients = figuresRead.then((figuresRaw) => institutionCodes(topBuckets(buyerBreakdownSchema.parse(figuresRaw.spanClients)).map((bucket) => bucket.key)))
  const spanRead = spanClients.then(async (clients) => {
    const raw = clients.length > 0 ? await sideRead((limit) => analysis('ProcurementSupplierSpanYears', spanFields(cui, latest, clients), limit), signal) : {}
    return { clients, raw: raw ?? null }
  })
  // Clients that could not be read fail the profile; the firm's own label is still asked for.
  const listedRead = keysRead.then((keys) => institutionCodes(ranking(buyerBreakdownSchema.parse(keys.directClients)).rows.map((row) => row.cui)))
  // A code the figures' echo says is withheld is not among the codes looked up (D6).
  const ownRead = figuresRead.then((figures) => (echoWithholds(figures.direct, cui) ? [] : [cui]))
  const namesRead = Promise.all([ownRead.catch(() => [cui]), listedRead.catch(() => []), spanClients.catch(() => [])]).then(async ([own, listed, span]) => {
    // D6: the publication the institutions' codes were read under; the release names fallback sends them, so it goes under it.
    const seenWithKeys = newestKey()
    const cuis = [...new Set([...own, ...listed, ...span])]
    // Without the registry's record the label is what names the page: it may take as long as the page itself.
    const ms = (await registryRead) ? SIDE_READ_DEADLINE_MS : Infinity
    const raw = cuis.length === 0 ? {} : ((await sideRead((limit) => graphqlQuery<Raw>(SUPPLIER_NAMES_QUERY, { cuis }, { operationName: 'ProcurementSupplierNames', signal: limit }), signal, { ms })) ?? null)
    // The spine holds a placeholder for some institutions; the firm's own direct purchases from them carry their name.
    const labelled = new Set(raw ? buyerLabelsSchema.parse(raw.labels ?? []).flatMap((label, index) => (label.status === 'named' && label.canonicalName ? [cuis[index]] : [])) : [])
    const directCuis = new Set([...listed, ...span])
    const unnamed = [...directCuis].filter((client) => !labelled.has(client))
    const fallback = raw && unnamed.length > 0 ? await sideRead((limit) => readDirectNames(cui, unnamed, limit, seenWithKeys), signal) : null
    return { cuis, raw, fallback: fallback ?? new Map<string, string>() }
  })
  const naming = Promise.all([registryRead, namesRead, figuresRead.catch(() => null), listedRead.catch(() => [])]).then(([registry, names, figures, listed]): SupplierNamed | null => {
    // Named as the whole profile names it (PROC-DG0B): by the figures' echo, or, without the figures, by the clients the
    // API lists for the code.
    if (figures ? echoWithholds(figures.direct, cui) : listed.length === 0) return null
    const soldDirectly = listed.length > 0 || [...pointsOf(buyerSeriesSchema.parse(figures?.directMonthsCount)).values()].some((count) => (count ?? 0) > 0)
    const name = registry ? displayCompanyName(registry.legalName) : labelNames(names).get(cui)
    return name ? { name, soldDirectly } : null
  })
  // Read by a server render whose profile failed, and by nobody else.
  naming.catch(() => undefined)
  onNaming?.(naming)

  const [keys, figuresRaw, categoriesRaw, names, span, weights, buyerYears, registry, cutoff] = await Promise.all([
    keysRead,
    figuresRead,
    categoriesRead,
    namesRead,
    spanRead,
    weightsRead,
    buyerYearsRead,
    registryRead,
    cutoffRead,
  ])
  const profile = mapSupplierProfile(cui, period, latest, {
    raw: { ...keys, ...figuresRaw, ...(categoriesRaw ?? {}) },
    names,
    span,
    weights,
    buyerYears,
    registry,
    cutoff: cutoff.cutoff,
    cutoffFailed: cutoff.failed,
  })
  // A withheld code (D6, PROC-DG0B) is named by nothing the profile carries, so neither the server's seed nor its HTML
  // holds its name: not the registry's record of it nor the spine's label for it, both read side by side before the echo
  // said so. The page shows the code alone, and no company profile for it.
  const withheld = echoWithholds(figuresRaw.direct, cui)
    ? { withheld: true as const, name: cui, nameUnread: undefined, registry: null, registryFailed: false, names: new Map([...profile.names].filter(([code]) => code !== cui)) }
    : {}
  // The last twelve months could not be told (no cutoff): the page describes the last complete year, served once and read again.
  return choice === RECENT && period.kind !== 'recent' ? { ...profile, ...withheld, partial: true } : { ...profile, ...withheld }
}

/**
 * Whether the API answered a supplier-scoped read for another code than the one asked: its `canonicalScope` echo says
 * `supplierCui=withheld` for a code D6 withholds or the names view does not show (PROC-DG0B, procurement-da-api,
 * 29 November 2026). The API answers such a code, never refuses it, so that a caller can't tell which codes are hidden.
 * Its figures are empty, as those of a cleared firm with no direct purchase, so the echo is the only sign. No echo, or
 * one naming no supplier, says nothing.
 */
export function echoWithholds(raw: unknown, cui: string): boolean {
  const parsed = buyerStatsSchema.safeParse(raw)
  return scopeEchoWithholds(parsed.success ? parsed.data.blocks[0]?.meta?.canonicalScope : null, cui)
}

/**
 * The period's largest direct purchases, within the same period as the
 * profile. A period that ends at the cutoff needs it: without it the read
 * fails (and is read again) rather than keep a list that runs past it — it
 * never falls back to a year, so a list is always the period asked for.
 */
export async function fetchProcurementSupplierDirect(cui: string, choice: PeriodChoice, limit: number, signal?: AbortSignal): Promise<readonly RecentRecord[]> {
  const latest = homeYear()
  const period = periodOf(choice, latest, needsCutoff(choice, latest) ? await untilAborted(readProcurementCutoff(latest), signal) : null)
  // The analysis's own records of the period, by the value its figures sum (with release 1, the counted value).
  return readLargestDirect({ supplierCui: cui, ...period.scope }, limit, 'ProcurementSupplierDirect', signal)
}
