import { useQuery } from '@tanstack/react-query'
import { z } from 'zod'
import { graphqlQuery } from '@/lib/graphql/graphql-client'
import { PROCUREMENT_PARTY_NAMES_QUERY, procurementPartyNamesResponseSchema } from '@/features/procurement/api/graphql/procurement-queries'
import { homeBreakdownBlockSchema, homeSeriesBlockSchema, homeStatsBlockSchema } from '@/features/procurement/api/graphql/procurement-home-queries'
import { readConcentration, readRanking, readRecords, type AnalyticsCutoff, type Concentration, type Ranking as AnalyticsRanking, type RecordRow } from '@/features/procurement/api/procurement-analytics-api'
import { useCutoff } from '@/features/procurement/hooks/use-procurement-analytics'
import { DEFAULT_QUERY, POPULATIONS, repaired, urlSearchOf, type AnalyticsUrlSearch, type GroupBy, type PopulationId, type Query } from '@/features/procurement/lib/analytics-model'
import { DA_QUERY_CACHE } from '@/features/procurement/lib/disclosure-cache'
import { DIRECT_COMPARABLE_FROM, tidyName, type Ranking } from '@/features/procurement/lib/home-model'
import { caReservedSupplierBucket, supplierBucketName } from '@/features/procurement/lib/withheld-party'

/**
 * The redesign's own reads, beside the front door's two (the national
 * picture, the categories). Live only: a failure surfaces in its band.
 *
 * - `trends`: ONE aliased request for what names no supplier — the buyers by
 *   awarded value, the procedure mix of every year, the direct purchases'
 *   months. On promotion these aliases fold into the national request.
 * - `sellers`, `largest`, `concentration`: the analytics page's own reads
 *   (`readRanking`, `readRecords`, `readConcentration`), pinned to the build
 *   and the disclosure publication of its cutoff, so the D6 rules they apply
 *   are the page's too. Browser only.
 * - `bands`: the direct purchases counted by value band, one aliased request.
 */

const AWARDS = { grain: 'contract', recordKind: 'contract_award' } as const
const DIRECT = { grain: 'direct_acquisition' } as const

const BREAKDOWN = 'rankedBy buckets { key kind displayKind displayName recordCount valueSum shareOfScope } meta { disclosureKey }'
const SERIES = 'points { bucket value } meta { disclosureKey }'
const STATS = 'recordCount withValueCount valueAwardedSum meta { disclosureKey }'

const STALE = 5 * 60 * 1000

// ───────────────────────────────────────────────────────────── trends ──

/** The first year the procedure mix is asked for; the page shows from the contract figures' own floor. */
export const PROCEDURE_FROM = 2019

export interface ProcedureYear {
  readonly year: number
  /** Awards with a procedure named, the shares' whole. */
  readonly total: number
  readonly rows: readonly { readonly key: string; readonly count: number }[]
}

export interface DirectMonth {
  /** `YYYY-MM`. */
  readonly month: string
  readonly value: number | null
  readonly count: number
}

export interface TrendsRead {
  readonly year: number
  /** The year's contract awards by buyer, by awarded value (provisional). */
  readonly buyers: Ranking
  /** The share of the awarded value the buyers past the ranking hold together. */
  readonly buyersRest: number | null
  readonly procedures: readonly ProcedureYear[]
  readonly months: readonly DirectMonth[]
}

const breakdowns = z.array(homeBreakdownBlockSchema)
const series = z.array(homeSeriesBlockSchema)

function trendsQuery(years: readonly number[]): string {
  const declarations = ['$awards: ProcurementAnalysisScopeInput', '$months: ProcurementAnalysisScopeInput', ...years.map((year) => `$p${year}: ProcurementAnalysisScopeInput`)]
  return `query ProcurementHomeTrends(${declarations.join(', ')}) {
    buyers: procurementBreakdown(scope: $awards, dimension: authority, topN: 10, rankBy: value) { ${BREAKDOWN} }
    monthValue: procurementSeries(scope: $months, bucket: month, measure: valueAwardedSum) { ${SERIES} }
    monthCount: procurementSeries(scope: $months, bucket: month, measure: recordCount) { ${SERIES} }
    ${years.map((year) => `p${year}: procurementBreakdown(scope: $p${year}, dimension: procedureType, topN: 12, rankBy: count) { ${BREAKDOWN} }`).join('\n    ')}
  }`
}

async function authorityNames(cuis: readonly string[], signal?: AbortSignal): Promise<ReadonlyMap<string, string>> {
  const names = new Map<string, string>()
  if (cuis.length === 0) return names
  const raw = await graphqlQuery<unknown>(
    PROCUREMENT_PARTY_NAMES_QUERY,
    { authorityCuis: cuis, supplierCuis: [], includeAuthorities: true, includeSuppliers: false },
    { operationName: 'ProcurementPartyNames', signal },
  )
  // Positional: the server answers each requested CUI in order.
  procurementPartyNamesResponseSchema.parse(raw).authorities?.forEach((label, index) => {
    const cui = cuis[index]
    if (cui && label.status === 'named' && label.canonicalName) names.set(cui, tidyName(label.canonicalName))
  })
  return names
}

export async function fetchTrends(year: number, signal?: AbortSignal): Promise<TrendsRead> {
  const years = Array.from({ length: year - PROCEDURE_FROM + 1 }, (_, index) => PROCEDURE_FROM + index)
  const variables: Record<string, unknown> = {
    awards: { ...AWARDS, year },
    months: { ...DIRECT, from: `${DIRECT_COMPARABLE_FROM}-01`, to: `${year + 1}-12` },
  }
  for (const each of years) variables[`p${each}`] = { ...AWARDS, year: each }
  const raw = await graphqlQuery<Record<string, unknown>>(trendsQuery(years), variables, { operationName: 'ProcurementHomeTrends', signal })
  const buyerBlock = breakdowns.parse(raw.buyers)[0]
  const top = (buyerBlock?.buckets ?? []).filter((bucket) => bucket.kind === 'top' && bucket.key !== null)
  const names = await authorityNames(top.map((bucket) => bucket.key ?? ''), signal)
  const counts = new Map((series.parse(raw.monthCount)[0]?.points ?? []).map((point) => [point.bucket, point.value ?? 0]))
  const values = new Map((series.parse(raw.monthValue)[0]?.points ?? []).map((point) => [point.bucket, point.value]))
  return {
    year,
    buyers: {
      rankedBy: buyerBlock?.rankedBy === 'value' ? 'value' : 'count',
      rows: top.map((bucket) => ({ key: bucket.key ?? '', label: names.get(bucket.key ?? '') ?? bucket.key ?? '', count: bucket.recordCount ?? 0, value: bucket.valueSum, share: bucket.shareOfScope })),
    },
    buyersRest: buyerBlock?.buckets?.find((bucket) => bucket.kind === 'other')?.shareOfScope ?? null,
    procedures: years.map((each) => {
      const rows = (breakdowns.parse(raw[`p${each}`])[0]?.buckets ?? []).flatMap((bucket) => (bucket.kind === 'top' && bucket.key && (bucket.recordCount ?? 0) > 0 ? [{ key: bucket.key, count: bucket.recordCount ?? 0 }] : []))
      return { year: each, total: rows.reduce((sum, row) => sum + row.count, 0), rows }
    }),
    months: [...counts.keys()]
      .filter((month) => /^\d{4}-\d{2}$/u.test(month))
      .sort()
      .map((month) => ({ month, count: counts.get(month) ?? 0, value: values.get(month) ?? null })),
  }
}

export function useTrends(year: number) {
  // D6: direct purchases' figures ride in this request.
  return useQuery({ queryKey: ['procurement', 'home-redesign', 'trends', year], queryFn: ({ signal }) => fetchTrends(year, signal), ...DA_QUERY_CACHE })
}

// ─────────────────────────────────────────────── the analytics' own reads ──

const awardsScope = (year: number) => ({ ...AWARDS, from: `${year}-01`, to: `${year}-12` })
const directScope = (year: number) => ({ ...DIRECT, from: `${year}-01`, to: `${year}-12` })

/** The key a pinned read is kept under: its build and the disclosure publication. */
function pin(cutoff: AnalyticsCutoff | undefined, population: 'contract' | 'direct'): string | null {
  return cutoff ? `${cutoff.builds[population]}|${cutoff.disclosure ?? 'unknown'}` : null
}

export interface SellersRead {
  /** The firms that won alone, ranked by awarded value; the reserved groups (`joint`, `withheld`) ride along, as the API ranks them. */
  readonly ranking: Ranking
  /** Shares of the year's awarded value: never added to anything else. */
  readonly shares: { readonly top: number; readonly others: number; readonly joint: number; readonly withheld: number }
  readonly jointValue: number | null
  readonly jointCount: number
}

function sellersOf(read: AnalyticsRanking): SellersRead {
  const groupOf = (bucket: AnalyticsRanking['buckets'][number]) => (bucket.kind !== 'top' ? bucket.kind : (caReservedSupplierBucket(bucket) ?? 'top'))
  const share = (group: string) => read.buckets.filter((bucket) => groupOf(bucket) === group).reduce((sum, bucket) => sum + (bucket.share ?? 0), 0)
  const joint = read.buckets.find((bucket) => caReservedSupplierBucket(bucket) === 'joint')
  return {
    ranking: {
      rankedBy: read.rankedBy,
      rows: read.buckets
        .filter((bucket) => bucket.kind === 'top' && bucket.key !== null)
        .map((bucket) => ({
          key: bucket.key ?? '',
          // The API's own name for the bucket (DA-009), a reserved group by what it holds.
          label: supplierBucketName('contract', bucket),
          count: bucket.count,
          value: bucket.money,
          share: bucket.share,
          displayKind: bucket.displayKind ?? null,
          displayName: bucket.displayName ?? null,
        })),
    },
    shares: { top: share('top'), others: share('other'), joint: share('joint'), withheld: share('withheld') },
    jointValue: joint?.money ?? null,
    jointCount: joint?.count ?? 0,
  }
}

/** Who wins the year's contract awards, by awarded value: the analytics page's supplier ranking. */
export function useSellers(year: number) {
  const cutoff = useCutoff()
  const kept = pin(cutoff.data, 'contract')
  const query = useQuery({
    queryKey: ['procurement', 'home-redesign', 'sellers', year, kept],
    enabled: cutoff.data !== undefined,
    staleTime: STALE,
    queryFn: async ({ signal }) => sellersOf(await readRanking(awardsScope(year), 'supplier', 10, 'value', cutoff.data?.builds.contract ?? null, signal, cutoff.data?.disclosure ?? null)),
  })
  return { ...query, isError: query.isError || cutoff.isError, retry: () => void (cutoff.isError ? cutoff.refetch() : query.refetch()) }
}

/** The year's 25 largest contract awards, as the analytics page lists them. */
export function useLargest(year: number) {
  const cutoff = useCutoff()
  const kept = pin(cutoff.data, 'contract')
  const query = useQuery({
    queryKey: ['procurement', 'home-redesign', 'largest', year, kept],
    enabled: cutoff.data !== undefined,
    staleTime: STALE,
    queryFn: ({ signal }) => readRecords(awardsScope(year), cutoff.data?.builds.contract ?? null, 'value_desc', 1, signal, cutoff.data?.disclosure ?? null),
  })
  return { ...query, isError: query.isError || cutoff.isError, retry: () => void (cutoff.isError ? cutoff.refetch() : query.refetch()) }
}

/** How much of the direct purchases' money the largest firms hold; read only when its view is open. */
export function useDirectConcentration(year: number, enabled: boolean) {
  const cutoff = useCutoff()
  const kept = pin(cutoff.data, 'direct')
  return useQuery<Concentration | null>({
    queryKey: ['procurement', 'home-redesign', 'concentration', year, kept],
    enabled: enabled && cutoff.data !== undefined,
    ...DA_QUERY_CACHE,
    queryFn: ({ signal }) => readConcentration(directScope(year), 'value', cutoff.data?.builds.direct ?? null, signal, cutoff.data?.disclosure ?? null),
  })
}

export type LargestRow = RecordRow

// ──────────────────────────────────────────────────────── value bands ──

/** The bands a direct purchase's value falls in, lei without VAT: lower edge kept, upper edge left out. */
export const VALUE_BANDS: readonly { readonly min: number; readonly max: number | null }[] = [
  { min: 0, max: 1_000 },
  { min: 1_000, max: 10_000 },
  { min: 10_000, max: 50_000 },
  { min: 50_000, max: 100_000 },
  { min: 100_000, max: 270_000 },
  { min: 270_000, max: null },
]

export interface ValueBand {
  readonly min: number
  readonly max: number | null
  readonly count: number
  readonly value: number
  /** Of the purchases with a value, and of their money. */
  readonly countShare: number
  readonly valueShare: number
}

const stats = z.object({ blocks: z.array(homeStatsBlockSchema) })

export async function fetchValueBands(year: number, signal?: AbortSignal): Promise<readonly ValueBand[]> {
  const variables: Record<string, unknown> = {}
  VALUE_BANDS.forEach((band, index) => {
    // Both bounds are inclusive on the API: a band stops a ban short of the next one's floor.
    variables[`b${index}`] = { ...DIRECT, year, valueMin: band.min, ...(band.max === null ? {} : { valueMax: band.max - 0.01 }) }
  })
  const query = `query ProcurementHomeValueBands(${VALUE_BANDS.map((_, index) => `$b${index}: ProcurementAnalysisScopeInput`).join(', ')}) {
    ${VALUE_BANDS.map((_, index) => `b${index}: procurementStats(scope: $b${index}) { blocks { ${STATS} } }`).join('\n    ')}
  }`
  const raw = await graphqlQuery<Record<string, unknown>>(query, variables, { operationName: 'ProcurementHomeValueBands', signal })
  const read = VALUE_BANDS.map((band, index) => {
    const block = stats.parse(raw[`b${index}`]).blocks[0]
    return { ...band, count: block?.recordCount ?? 0, value: block?.valueAwardedSum ?? 0 }
  })
  const counts = read.reduce((sum, band) => sum + band.count, 0)
  const money = read.reduce((sum, band) => sum + band.value, 0)
  return read.map((band) => ({ ...band, countShare: counts > 0 ? band.count / counts : 0, valueShare: money > 0 ? band.value / money : 0 }))
}

export function useValueBands(year: number, enabled: boolean) {
  return useQuery({ queryKey: ['procurement', 'home-redesign', 'bands', year], enabled, queryFn: ({ signal }) => fetchValueBands(year, signal), ...DA_QUERY_CACHE })
}

// ──────────────────────────────────────────────────────────── months ──

export interface MonthCell {
  readonly month: string
  readonly value: number | null
  /** Past the source's newest complete month: drawn as not yet complete, never as a fall. */
  readonly incomplete: boolean
}

export interface MonthGrid {
  readonly years: readonly { readonly year: number; readonly cells: readonly (MonthCell | null)[]; readonly total: number | null; readonly part: boolean }[]
  /** The complete months' largest value: the scale's top. */
  readonly max: number
  /** Per calendar month (0–11), in how many of the complete years it was the year's largest. */
  readonly peaks: readonly number[]
  readonly completeYears: number
}

/** The direct purchases' months as a year × month grid, through the cutoff. */
export function monthGrid(months: readonly DirectMonth[], cutoff: string | null): MonthGrid {
  const byMonth = new Map(months.map((point) => [point.month, point]))
  const first = Number(months[0]?.month.slice(0, 4) ?? DIRECT_COMPARABLE_FROM)
  const last = cutoff ? Number(cutoff.slice(0, 4)) : Number(months[months.length - 1]?.month.slice(0, 4) ?? first)
  const peaks = Array.from({ length: 12 }, () => 0)
  let max = 0
  let completeYears = 0
  const years = []
  for (let year = first; year <= last; year += 1) {
    const cells = Array.from({ length: 12 }, (_, index): MonthCell | null => {
      const month = `${year}-${String(index + 1).padStart(2, '0')}`
      const point = byMonth.get(month)
      if (!point) return null
      return { month, value: point.value, incomplete: cutoff !== null && month > cutoff }
    })
    const complete = cells.filter((cell): cell is MonthCell => cell !== null && !cell.incomplete && cell.value !== null)
    for (const cell of complete) max = Math.max(max, cell.value ?? 0)
    const part = complete.length < 12
    if (!part) {
      completeYears += 1
      const top = complete.reduce((best, cell) => ((cell.value ?? 0) > (best.value ?? 0) ? cell : best))
      const at = Number(top.month.slice(5)) - 1
      peaks[at] = (peaks[at] ?? 0) + 1
    }
    years.push({ year, cells, total: complete.length > 0 ? complete.reduce((sum, cell) => sum + (cell.value ?? 0), 0) : null, part })
  }
  return { years, max, peaks, completeYears }
}

// ───────────────────────────────────────────────────────────── links ──

/** An analytics address for a question, written by the analytics model itself. */
export function analyticsLink(tip: PopulationId, year: number, dupa: GroupBy, extra: Partial<Query> = {}): AnalyticsUrlSearch {
  return urlSearchOf(repaired({ ...DEFAULT_QUERY, tip, period: { kind: 'year', year }, dupa, masura: POPULATIONS[tip].defaultMeasure, ...extra }))
}
