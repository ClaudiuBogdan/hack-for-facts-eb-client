import { graphqlQuery, GraphQLRequestError } from '@/lib/graphql/graphql-client'
import {
  SUPPLIER_AWARD_PAGE_SIZE,
  SUPPLIER_AWARD_PAGES,
  SUPPLIER_AWARD_TOTALS_QUERY,
  SUPPLIER_AWARD_YEARS,
  SUPPLIER_AWARDS_MORE_QUERY,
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
import { readCutoffOutcome, untilAborted } from './procurement-cutoff'
import { CA_TOTAL_KINDS, isCaWinnerCode } from '../lib/contract-award-model'
import { homeYear } from '../lib/home-model'
import { lastDayOf, needsCutoff, periodOf, throughMonth, type PeriodChoice } from '../lib/profile-period'
import { mapSupplierAwards, mapSupplierAwardTotals, type SupplierAwards, type SupplierAwardTotals } from '../lib/supplier-awards-model'

/**
 * A supplier's contract awards for its page (PROC-KB0Z step 1), read in the
 * browser only, as the buyer's are: every answer is no-store at the API (a
 * winner's code or name can be withdrawn without its date moving), so the
 * server render of the page carries none, and nothing is kept past the page
 * that shows it.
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

/** The window of the page's period, as the API is asked it: the period's own start, which the API raises to its floor. */
export function supplierAwardWindow(choice: PeriodChoice, latest: number, cutoff: Parameters<typeof periodOf>[2]): { readonly from: string; readonly to: string } {
  const period = periodOf(choice, latest, cutoff)
  return { from: `${period.from}-01`, to: period.through ? lastDayOf(period.through) : `${period.year}-12-31` }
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

export async function fetchSupplierContractAwards(cui: string, choice: PeriodChoice, signal?: AbortSignal): Promise<SupplierAwardsRead> {
  // Not a code the API takes for a winner: nothing is asked.
  if (!isCaWinnerCode(cui)) return { kind: 'missing' }
  const latest = homeYear()
  // The period and the year in progress end at SEAP's cutoff, as the profile's do; without it the profile falls back
  // to the last complete year, and so does this read.
  const { cutoff } = await untilAborted(readCutoffOutcome(latest), signal)
  const window = supplierAwardWindow(choice, latest, needsCutoff(choice, latest) ? cutoff : null)
  const years = supplierAwardYears(latest, cutoff)
  const asked = years.flatMap((entry) => (entry.to === null ? [] : [entry]))
  const variables: Record<string, unknown> = { code: cui, from: window.from, to: window.to }
  asked.forEach((entry, index) => {
    variables[`${supplierAwardYearAlias(index)}From`] = entry.from
    variables[`${supplierAwardYearAlias(index)}To`] = entry.to
  })

  const read = async (): Promise<FirstAnswer> => {
    const raw = await graphqlQuery<Record<string, unknown>>(supplierAwardsQuery(asked.length), variables, { operationName: 'ProcurementSupplierAwards', signal })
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
  for (let page = 2; page <= SUPPLIER_AWARD_PAGES && rows.length === (page - 1) * SUPPLIER_AWARD_PAGE_SIZE && first.records.hasMore; page += 1) {
    const more = await readMore(cui, window, page, signal)
    // Another snapshot (a republish between the reads): the awards already read stand, the later page is not mixed in.
    if (more === null || snapshotOf(more) !== snapshotOf(first.records)) break
    rows.push(...more.items)
    if (!more.hasMore) break
  }

  let yearIndex = 0
  const counted = years.map((entry) => ({ year: entry.year, counts: entry.to === null ? null : (first.years[yearIndex++] ?? null) }))
  return {
    kind: 'found',
    awards: mapSupplierAwards({ cui, summary: first.summary, years: counted, rows, total: first.records.total, depthLimited: first.records.depthLimited, askedFrom: window.from }),
  }
}

/** A later page; null when it failed (the awards already read stand, as the largest of fewer). */
async function readMore(cui: string, window: { readonly from: string; readonly to: string }, page: number, signal?: AbortSignal): Promise<RawSupplierAwardPage | null> {
  try {
    const raw = await graphqlQuery<unknown>(SUPPLIER_AWARDS_MORE_QUERY, { code: cui, ...window, page }, { operationName: 'ProcurementSupplierAwardsMore', signal })
    return supplierAwardsMoreSchema.parse(raw).records
  } catch (error) {
    if (signal?.aborted) throw error
    return null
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
