import { isAuthRequired } from '@/lib/api/auth-required'
import { graphqlQuery, GraphQLRequestError } from '@/lib/graphql/graphql-client'
import {
  SUPPLIER_AWARD_PAGE_SIZE,
  SUPPLIER_AWARD_PAGES,
  SUPPLIER_AWARD_TOTALS_QUERY,
  SUPPLIER_AWARD_YEARS,
  SUPPLIER_AWARDS_ANY_QUERY,
  SUPPLIER_AWARDS_MORE_QUERY,
  supplierAwardsAnySchema,
  supplierAwardCountsSchema,
  supplierAwardPageSchema,
  supplierAwardsMoreSchema,
  supplierAwardsQuery,
  supplierAwardSummarySchema,
  supplierAwardTotalsResponseSchema,
  supplierAwardYearAlias,
  type RawSupplierAwardCounts,
  type RawSupplierAwardPage,
  type RawSupplierAwardRow,
  type RawSupplierAwardSummary,
} from './graphql/procurement-supplier-award-queries'
import { CaTotalsOffError, isMissingCode, readConsistent } from './procurement-contract-award-api'
import { CA_TOTAL_KINDS, isCaWinnerCode } from '../lib/contract-award-model'
import { lastDayOf, throughMonth, type Cutoff, type ProfilePeriod } from '../lib/profile-period'
import { mapSupplierAwards, mapSupplierAwardTotals, type SupplierAwards, type SupplierAwardTotals } from '../lib/supplier-awards-model'

/**
 * A supplier's contract awards for its page (PROC-KB0Z step 1), read in the
 * browser only, as the buyer's are: every answer is no-store at the API (a
 * winner's code or name can be withdrawn without its date moving), so the
 * server render of the page carries none, and nothing is kept past the page
 * that shows it. The server asks only whether a firm with no direct purchase
 * has any award, for its robots line (`fetchSupplierHasAwards`).
 *
 * One request carries the period's counts, the years' counts and the first
 * page of the largest awards; a second page follows only when there is one.
 * The fields read their own snapshots: the answer is kept only when every
 * one names the same `dataAsOf` and `disclosureKey`, else read once more,
 * and a second disagreement fails the read. A second page on another
 * snapshot is dropped: the page then lists the first page's awards only.
 */

/** A supplier's awards as read: found, or none for the code — refused, unknown or not in the API's form, all alike. */
export type SupplierAwardsRead = { readonly kind: 'found'; readonly awards: SupplierAwards } | { readonly kind: 'missing' }

interface FirstAnswer {
  readonly summary: RawSupplierAwardSummary
  readonly years: readonly (RawSupplierAwardCounts | null)[]
  readonly records: RawSupplierAwardPage
}

/**
 * What the awards are read for: the profile's own resolved period (never the period asked, which a cutoff read in the
 * browser could resolve otherwise), and the years the chart counts.
 */
export interface SupplierAwardsRequest {
  readonly cui: string
  readonly from: string
  readonly to: string
  readonly years: readonly { readonly year: number; readonly from: string; readonly to: string | null }[]
}

/**
 * The request for the profile shown: its period's own start (the API raises it to its floor) and end. Null for a year in
 * progress with no cutoff in it: its end is unknown, so its awards are not read — never counted through December.
 */
export function supplierAwardsRequestOf(profile: { readonly cui: string; readonly period: ProfilePeriod; readonly latest: number; readonly cutoff: Cutoff }): SupplierAwardsRequest | null {
  const { period } = profile
  if (period.through === null && period.year > profile.latest) return null
  return {
    cui: profile.cui,
    from: `${period.from}-01`,
    to: period.through ? lastDayOf(period.through) : `${period.year}-12-31`,
    years: supplierAwardYears(profile.latest, profile.cutoff),
  }
}

/**
 * The years counted, oldest first: the newest `SUPPLIER_AWARD_YEARS` through the year in progress. The year in
 * progress is counted through the cutoff month, and not asked without one.
 */
export function supplierAwardYears(latest: number, cutoff: Parameters<typeof throughMonth>[1]): readonly { readonly year: number; readonly from: string; readonly to: string | null }[] {
  const part = latest + 1
  return Array.from({ length: SUPPLIER_AWARD_YEARS }, (_, index) => {
    const year = part - SUPPLIER_AWARD_YEARS + 1 + index
    if (year < part) return { year, from: `${year}-01-01`, to: `${year}-12-31` }
    const through = throughMonth(part, cutoff)
    return { year, from: `${year}-01-01`, to: through ? lastDayOf(through) : null }
  })
}

const snapshotOf = (field: { readonly dataAsOf: string; readonly disclosureKey: string }) => `${field.dataAsOf}|${field.disclosureKey}`

/**
 * `laterPages`: whether the read may go past the first page — a signed-in reader's only (owner, 1 December 2026). Without
 * it the first page stands with its summary, and the awards say a later page was held back (`pastFirstPage`).
 */
export async function fetchSupplierContractAwards(request: SupplierAwardsRequest, signal?: AbortSignal, { laterPages = true }: { readonly laterPages?: boolean } = {}): Promise<SupplierAwardsRead> {
  const { cui, years } = request
  const window = { from: request.from, to: request.to }
  // Not a code the API takes for a winner: nothing is asked.
  if (!isCaWinnerCode(cui)) return { kind: 'missing' }
  const asked = years.flatMap((entry) => (entry.to === null ? [] : [entry]))
  const variables: Record<string, unknown> = { code: cui, from: window.from, to: window.to }
  asked.forEach((entry, index) => {
    variables[`${supplierAwardYearAlias(index)}From`] = entry.from
    variables[`${supplierAwardYearAlias(index)}To`] = entry.to
  })

  const read = async (): Promise<FirstAnswer> => {
    const raw = await graphqlQuery<Record<string, unknown>>(supplierAwardsQuery(asked.length), variables, { operationName: 'ProcurementSupplierAwards', expectedErrorCodes: ['NOT_FOUND'], signal })
    return {
      summary: supplierAwardSummarySchema.parse(raw.summary),
      years: asked.map((_, index) => supplierAwardCountsSchema.parse(raw[supplierAwardYearAlias(index)])),
      records: supplierAwardPageSchema.parse(raw.records),
    }
  }
  const same = (answer: FirstAnswer) => {
    const key = snapshotOf(answer.summary)
    return answer.years.every((counts) => counts === null || snapshotOf(counts) === key) && snapshotOf(answer.records) === key
  }

  let first: FirstAnswer
  try {
    first = await readConsistent(read, same, signal)
  } catch (error) {
    if (!signal?.aborted && isMissingCode(error)) return { kind: 'missing' }
    throw error
  }

  const rows: RawSupplierAwardRow[] = [...first.records.items]
  let pastFirstPage: SupplierAwards['pastFirstPage']
  for (let page = 2; page <= SUPPLIER_AWARD_PAGES && rows.length === (page - 1) * SUPPLIER_AWARD_PAGE_SIZE && first.records.hasMore; page += 1) {
    // A reader not signed in (or not known yet): the first page stands, and the page says the rest needs a sign-in.
    if (!laterPages) {
      pastFirstPage = 'held'
      break
    }
    const more = await readMore(cui, window, page, signal)
    // The code refused now (withdrawn between the reads): none for it, the first page included — never the older half.
    if (more === 'missing') return { kind: 'missing' }
    // The API refused the later page (a session it no longer accepts): the first page stands, with the way to sign in again.
    if (more === 'refused') {
      pastFirstPage = 'refused'
      break
    }
    // Another snapshot (a republish between the reads): the awards already read stand, the later page is not mixed in.
    if (more === null || snapshotOf(more) !== snapshotOf(first.records)) break
    rows.push(...more.items)
    if (!more.hasMore) break
  }

  let yearIndex = 0
  const counted = years.map((entry) => ({ year: entry.year, counts: entry.to === null ? null : (first.years[yearIndex++] ?? null) }))
  return {
    kind: 'found',
    awards: mapSupplierAwards({ cui, summary: first.summary, years: counted, rows, total: first.records.total, depthLimited: first.records.depthLimited, askedFrom: window.from, pastFirstPage }),
  }
}

/** A yes or no about a code's awards, with the snapshot it was read in; none for a refusal, which names no snapshot. */
export interface SupplierAwardsAnswer {
  readonly awarded: boolean
  readonly dataAsOf: string | null
}

/**
 * Whether the code won any published award, for the server render's robots line alone (owner, D5, via root 28 November
 * 2026: a firm with awards and no direct purchase is indexed as any supplier's page). Only a yes or no and its snapshot
 * are read; no award, name or count reaches the render. No for a code the API refuses (NOT_FOUND, INVALID_INPUT: a
 * withheld or person's code): its refusal never says whether the code won anything, and that page stays out of search
 * engines. A failed or timed-out read throws, and is never taken for a no.
 */
export async function fetchSupplierHasAwards(cui: string, signal?: AbortSignal): Promise<SupplierAwardsAnswer> {
  if (!isCaWinnerCode(cui)) return { awarded: false, dataAsOf: null }
  try {
    const raw = await graphqlQuery<unknown>(SUPPLIER_AWARDS_ANY_QUERY, { code: cui }, { operationName: 'ProcurementSupplierAwardsAny', expectedErrorCodes: ['NOT_FOUND'], signal })
    const { summary } = supplierAwardsAnySchema.parse(raw)
    return { awarded: summary.recordCount > 0, dataAsOf: summary.dataAsOf }
  } catch (error) {
    if (!signal?.aborted && isMissingCode(error)) return { awarded: false, dataAsOf: null }
    throw error
  }
}

/**
 * A later page; null when it failed (the awards already read stand, as the largest of fewer), `missing` when the API now
 * refuses the code (NOT_FOUND, INVALID_INPUT), `refused` when it refuses the page to a reader not signed in (AUTH_REQUIRED).
 */
async function readMore(cui: string, window: { readonly from: string; readonly to: string }, page: number, signal?: AbortSignal): Promise<RawSupplierAwardPage | null | 'missing' | 'refused'> {
  try {
    const raw = await graphqlQuery<unknown>(SUPPLIER_AWARDS_MORE_QUERY, { code: cui, ...window, page }, { operationName: 'ProcurementSupplierAwardsMore', expectedErrorCodes: ['NOT_FOUND'], auth: 'gated', signal })
    return supplierAwardsMoreSchema.parse(raw).records
  } catch (error) {
    if (signal?.aborted) throw error
    if (isAuthRequired(error)) return 'refused'
    return isMissingCode(error) ? 'missing' : null
  }
}

/** The one request's client key, echoed back by the API. */
const TOTALS_REQUEST_ID = 'supplier-contract-awards'

/**
 * A supplier's contract-award money in the page's window: the money build's
 * figures per value kind, or withheld. Its own read, apart from the counts
 * and the list, so a totals failure leaves those standing.
 */
export async function fetchSupplierContractAwardTotals(request: { readonly cui: string; readonly from: string; readonly to: string }, signal?: AbortSignal): Promise<SupplierAwardTotals> {
  const requests = [
    {
      id: TOTALS_REQUEST_ID,
      filters: { procurementKinds: ['contract_award'], supplierCode: request.cui, from: request.from, to: request.to },
      valueKinds: [...CA_TOTAL_KINDS],
    },
  ]
  let raw
  try {
    raw = supplierAwardTotalsResponseSchema.parse(await graphqlQuery<unknown>(SUPPLIER_AWARD_TOTALS_QUERY, { requests }, { operationName: 'ProcurementSupplierAwardTotals', signal }))
  } catch (error) {
    throw !signal?.aborted && error instanceof GraphQLRequestError && error.graphQLErrors.some((entry) => entry.extensions?.code === 'SERVICE_UNAVAILABLE') ? new CaTotalsOffError() : error
  }
  const answer = raw.totals?.find((entry) => entry.id === TOTALS_REQUEST_ID)
  // A null field with no error, or no answer for the request: nothing to show, and never zero.
  if (!answer) throw new CaTotalsOffError()
  return mapSupplierAwardTotals(answer)
}
