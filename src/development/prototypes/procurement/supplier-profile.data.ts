import { useQuery } from '@tanstack/react-query'
import { buyerBreakdownSchema, buyerSeriesSchema, buyerStatsSchema, procurementBuyerQuery, type BuyerField } from '@/features/procurement/api/graphql/procurement-buyer-queries'
import { DA_QUERY_CACHE } from '@/features/procurement/lib/disclosure-cache'
import { DIRECT_COMPARABLE_FROM } from '@/features/procurement/lib/home-model'
import type { PeriodScope, ProfilePeriod } from '@/features/procurement/lib/profile-period'
import { graphqlQuery } from '@/lib/graphql/graphql-client'

/**
 * What the prototype reads beyond the supplier page's own hooks: two aliased
 * analysis requests, both for the profile's own resolved period.
 *
 * 1. The timeline: direct purchases per month since 2019 (the profile reads
 *    them too and keeps only the years), the institutions per year, and the
 *    period's contract awards by procedure type.
 * 2. The period's direct purchases by value band (row filters, slow for a
 *    large firm): read late, in three small requests one after the other, so
 *    nothing else waits on them.
 *
 * Built with the buyer page's document builder, so every block names the D6
 * state it was served under, and kept by no cache past its read
 * (`DA_QUERY_CACHE`), as the supplier page's own reads.
 */

type Raw = Readonly<Record<string, unknown>>

const DIRECT = { grain: 'direct_acquisition' } as const

/** The analysis scope of the period the profile resolved: its months when it stops at SEAP's cutoff, else its year. */
export function periodScope(period: ProfilePeriod): PeriodScope {
  return period.through ? { from: period.from, to: period.through } : { year: period.year }
}

export interface MonthFigure {
  /** `YYYY-MM`. */
  readonly month: string
  readonly value: number | null
  readonly count: number | null
}

export interface ProcedureMix {
  /** The API answered: an abstained breakdown's empty buckets are no answer. */
  readonly served: boolean
  readonly rows: readonly { readonly key: string; readonly count: number }[]
  /** Awards past the listed procedures, or with none on record. */
  readonly unlisted: number
  /** The awards the analysis counts in the period: the mix's own denominator. */
  readonly total: number
}

export interface SupplierTimeline {
  readonly months: readonly MonthFigure[]
  /** Distinct institutions with a direct purchase from the firm, per calendar year. */
  readonly buyersByYear: readonly { readonly year: number; readonly count: number }[]
  readonly procedures: ProcedureMix
}

function pointsOf(raw: unknown): ReadonlyMap<string, number | null> {
  return new Map((buyerSeriesSchema.parse(raw ?? [])[0]?.points ?? []).map((point) => [point.bucket, point.value]))
}

function timelineFields(cui: string, period: ProfilePeriod, latest: number): BuyerField[] {
  const span = { supplierCui: cui, ...DIRECT, from: `${DIRECT_COMPARABLE_FROM}-01`, to: `${latest + 1}-12` }
  return [
    { alias: 'monthsValue', kind: 'series', scope: span, args: 'bucket: month, measure: valueAwardedSum' },
    { alias: 'monthsCount', kind: 'series', scope: span, args: 'bucket: month, measure: recordCount' },
    { alias: 'buyersByYear', kind: 'series', scope: span, args: 'bucket: year, measure: distinctAuthorities' },
    { alias: 'procedures', kind: 'breakdown', scope: { supplierCui: cui, grain: 'contract', ...periodScope(period) }, args: 'dimension: procedureType, topN: 12, rankBy: count', withVerdict: true },
  ]
}

async function fetchSupplierTimeline(cui: string, period: ProfilePeriod, latest: number, signal?: AbortSignal): Promise<SupplierTimeline> {
  const fields = timelineFields(cui, period, latest)
  const variables = Object.fromEntries(fields.map((field) => [field.alias, field.scope]))
  const raw = await graphqlQuery<Raw>(procurementBuyerQuery('ProtoSupplierTimeline', fields, false), variables, { operationName: 'ProtoSupplierTimeline', signal })
  const values = pointsOf(raw.monthsValue)
  const counts = pointsOf(raw.monthsCount)
  const months = [...new Set([...values.keys(), ...counts.keys()])].sort().map((month) => ({ month, value: values.get(month) ?? null, count: counts.get(month) ?? null }))
  const buyersByYear = [...pointsOf(raw.buyersByYear)].flatMap(([bucket, value]) => (value !== null ? [{ year: Number(bucket), count: value }] : [])).sort((a, b) => a.year - b.year)
  const block = buyerBreakdownSchema.parse(raw.procedures ?? [])[0]
  const buckets = block?.buckets ?? []
  const rows = buckets.flatMap((bucket) => (bucket.kind === 'top' && bucket.key && (bucket.recordCount ?? 0) > 0 ? [{ key: bucket.key, count: bucket.recordCount ?? 0 }] : []))
  const unlisted = buckets.filter((bucket) => bucket.kind !== 'top').reduce((sum, bucket) => sum + (bucket.recordCount ?? 0), 0)
  return {
    months,
    buyersByYear,
    procedures: { served: block !== undefined && block.meta?.answerability !== 'abstained', rows, unlisted, total: rows.reduce((sum, row) => sum + row.count, 0) + unlisted },
  }
}

/** Keyed by the firm and the profile's own resolved period: never read for a period the page does not show. */
/** Null asks nothing: a placeholder profile (another period's), or a withheld code. */
export function useSupplierTimeline(request: { readonly cui: string; readonly period: ProfilePeriod; readonly latest: number } | null) {
  return useQuery({
    queryKey: ['procurement', 'supplier', 'proto-timeline', request?.cui ?? '', request?.period.from ?? '', request?.period.through ?? String(request?.period.year ?? ''), request?.latest ?? 0] as const,
    queryFn: ({ signal }) => fetchSupplierTimeline(request!.cui, request!.period, request!.latest, signal),
    ...DA_QUERY_CACHE,
    enabled: request !== null,
  })
}

// ─────────────────────────────────────────────────────── value bands ──

/**
 * Round bands, never the law's thresholds: those differ by year and by what
 * is bought (goods and services, works), which a band cannot say. The API's
 * bounds are inclusive at both ends, so a band stops 0.01 lei short of the next.
 */
export const VALUE_BANDS = [
  { key: 'b0', min: null, max: 999.99 },
  { key: 'b1', min: 1_000, max: 9_999.99 },
  { key: 'b2', min: 10_000, max: 49_999.99 },
  { key: 'b3', min: 50_000, max: 99_999.99 },
  { key: 'b4', min: 100_000, max: 249_999.99 },
  { key: 'b5', min: 250_000, max: null },
] as const

/** Fewer valued purchases than this and the bands are a list of zeros: the largest records say it better. */
export const VALUE_BANDS_FROM = 10

export type ValueBandKey = (typeof VALUE_BANDS)[number]['key']

export interface ValueBandFigure {
  readonly key: ValueBandKey
  readonly count: number
  readonly value: number
}

/**
 * How the bands are split over requests. A large firm's six row-filtered reads in one request ran past the API's time
 * limit (about 15 s; measured 2026-12-01 on a firm with 56,000 purchases, most of them in the two smallest bands): those
 * two go alone, the rest together.
 */
const BAND_REQUESTS: readonly (readonly ValueBandKey[])[] = [['b0'], ['b1'], ['b2', 'b3', 'b4', 'b5']]

async function fetchSupplierValueBands(cui: string, period: ProfilePeriod, signal?: AbortSignal): Promise<readonly ValueBandFigure[]> {
  const fields: BuyerField[] = VALUE_BANDS.map((band) => ({
    alias: band.key,
    kind: 'stats',
    scope: { supplierCui: cui, ...DIRECT, ...periodScope(period), ...(band.min !== null ? { valueMin: band.min } : {}), ...(band.max !== null ? { valueMax: band.max } : {}) },
  }))
  // One request after the other, never side by side: the API queues one reader's requests anyway.
  let raw: Raw = {}
  for (const keys of BAND_REQUESTS) {
    const batch = fields.filter((field) => keys.some((key) => key === field.alias))
    const variables = Object.fromEntries(batch.map((field) => [field.alias, field.scope]))
    const answer = await graphqlQuery<Raw>(procurementBuyerQuery('ProtoSupplierValueBands', batch, false), variables, { operationName: 'ProtoSupplierValueBands', signal })
    raw = { ...raw, ...answer }
  }
  return VALUE_BANDS.map((band) => {
    const block = buyerStatsSchema.parse(raw[band.key]).blocks[0]
    return { key: band.key, count: block?.withValueCount ?? 0, value: block?.valueAwardedSum ?? 0 }
  })
}

export function useSupplierValueBands(request: { readonly cui: string; readonly period: ProfilePeriod } | null) {
  return useQuery({
    queryKey: ['procurement', 'supplier', 'proto-bands', request?.cui ?? '', request?.period.from ?? '', request?.period.through ?? String(request?.period.year ?? '')] as const,
    queryFn: ({ signal }) => fetchSupplierValueBands(request!.cui, request!.period, signal),
    // Row filters are slow for a large firm, and the API queues one reader's requests: a failed read is tried once more, not thrice.
    retry: 1,
    ...DA_QUERY_CACHE,
    enabled: request !== null,
  })
}
