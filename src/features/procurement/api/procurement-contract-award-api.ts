import { isAuthRequired } from '@/lib/api/auth-required'
import { graphqlQuery, GraphQLRequestError } from '@/lib/graphql/graphql-client'
import { throwIfCancelled, withDeadline } from '@/lib/ssr/deadline-signal'
import {
  contractAwardResponseSchema,
  contractAwardsResponseSchema,
  contractAwardTotalsResponseSchema,
  cpvNamesResponseSchema,
  PROCUREMENT_CONTRACT_AWARD_QUERY,
  PROCUREMENT_CONTRACT_AWARD_TOTALS_QUERY,
  PROCUREMENT_CONTRACT_AWARDS_QUERY,
  PROCUREMENT_CPV_NAMES_QUERY,
  PROCUREMENT_WINNER_CONTRACT_AWARDS_QUERY,
  winnerContractAwardsResponseSchema,
} from './graphql/procurement-contract-award-queries'
import {
  CA_PAGE_SIZE,
  CA_TOTAL_KINDS,
  isCaWinnerCode,
  isContractAwardId,
  mapBuyerContractAwards,
  mapBuyerContractAwardTotals,
  mapContractAward,
  mapWinnerContractAwards,
  type BuyerContractAwards,
  type BuyerContractAwardTotals,
  type CaSort,
  type ContractAward,
  type WinnerContractAwards,
} from '../lib/contract-award-model'
import { cpvKey, type DpLabel } from '../lib/direct-purchase-model'

/**
 * Contract awards from procurement v3 (PROC-KB0Z step 1), read from the
 * browser and, for one award's page, the server render. Every answer is
 * no-store at the API: nothing here is kept beyond the read that carried it.
 */

/** The API serves no contract awards now (its switch off): the current state, not a failure, and not „none". */
export class CaRecordsOffError extends Error {
  constructor() {
    super('The API does not serve contract awards now.')
    this.name = 'CaRecordsOffError'
  }
}

/** The API serves no contract-award money now (totals v2 off, busy, or its build not served): said as such, not as zero. */
export class CaTotalsOffError extends Error {
  constructor() {
    super('The API does not serve contract-award totals now.')
    this.name = 'CaTotalsOffError'
  }
}

/**
 * The adapter has already read once more (a snapshot mismatch, a republish) and the second read failed too: the read
 * failed, and nothing reads it again on its own — the reader's retry asks afresh.
 */
export class CaReadSpentError extends Error {
  constructor(readonly cause: unknown) {
    super('The contract-award read failed after its second attempt.')
    this.name = 'CaReadSpentError'
  }
}

/** The two halves of one read stood on different snapshots twice running: the read failed, and is read again. */
export class CaSnapshotMismatchError extends Error {
  constructor() {
    super('The contract-award counts and list were read from different snapshots.')
    this.name = 'CaSnapshotMismatchError'
  }
}

const codesOf = (error: unknown): readonly unknown[] => (error instanceof GraphQLRequestError ? error.graphQLErrors.map((entry) => entry.extensions?.code) : [])

const hasCode = (error: unknown, code: string): boolean => codesOf(error).includes(code)

/**
 * The data was republished while the API read it (server `ca-records-repo.ts`: SERVICE_UNAVAILABLE, „repeat the
 * request"): not the switch, and read once more at once.
 */
export function isRepublished(error: unknown): boolean {
  return error instanceof GraphQLRequestError && error.graphQLErrors.some((entry) => entry.extensions?.code === 'SERVICE_UNAVAILABLE' && /republished|repeat the request/iu.test(entry.message))
}

/** Any other SERVICE_UNAVAILABLE for a contract-award field: the API serves none now (its switch off, no grant, no data yet). */
function offOr(error: unknown, signal: AbortSignal | undefined): unknown {
  return !signal?.aborted && hasCode(error, 'SERVICE_UNAVAILABLE') && !isRepublished(error) ? new CaRecordsOffError() : error
}

/** One read, made once more when the data was republished under it; a second republish fails it as a read. */
async function readOnceMore<T>(read: () => Promise<T>, signal: AbortSignal | undefined): Promise<T> {
  try {
    return await read()
  } catch (error) {
    if (signal?.aborted || !isRepublished(error)) throw error
  }
  return secondRead(read, signal)
}

/** The adapter's second read: the switch off is said as such, an abort goes through, any other failure is spent. */
async function secondRead<T>(read: () => Promise<T>, signal: AbortSignal | undefined): Promise<T> {
  try {
    return await read()
  } catch (error) {
    // A later page refused to a reader not signed in (owner, 1 December 2026) stays itself: the list offers the sign-in.
    if (signal?.aborted || isAuthRequired(error)) throw error
    const off = offOr(error, signal)
    throw off instanceof CaRecordsOffError ? off : new CaReadSpentError(error)
  }
}

export interface BuyerContractAwardsRequest {
  readonly cui: string
  readonly from: string
  readonly to: string
  readonly sort: CaSort
  readonly page: number
}

/**
 * A buyer's counts and one page of its records. The two fields read their own
 * snapshots: when their `dataAsOf` differ the pair is read once more, and a
 * second mismatch fails the read rather than show counts and rows of two
 * builds side by side.
 */
export async function fetchBuyerContractAwards(request: BuyerContractAwardsRequest, signal?: AbortSignal): Promise<BuyerContractAwards> {
  const variables = { buyerFiscalCode: request.cui, from: request.from, to: request.to, sort: request.sort, page: request.page, pageSize: CA_PAGE_SIZE }
  const read = () => graphqlQuery<unknown>(PROCUREMENT_CONTRACT_AWARDS_QUERY, variables, { operationName: 'ProcurementContractAwards', auth: request.page > 1 ? 'gated' : 'none', signal }).then((data) => contractAwardsResponseSchema.parse(data))
  return mapBuyerContractAwards(await readPair(read, signal))
}

/**
 * Counts and a page read together, both halves on one snapshot: read once
 * more on a mismatch, then failed. Two reads at most, whatever made the
 * first one repeat: a republish already spent the second read.
 */
function readPair<T extends { readonly summary: { readonly dataAsOf: string }; readonly records: { readonly dataAsOf: string } }>(read: () => Promise<T>, signal: AbortSignal | undefined): Promise<T> {
  return readConsistent(read, (answer) => answer.summary.dataAsOf === answer.records.dataAsOf, signal)
}

/**
 * Several contract-award fields read in one request, each on its own snapshot: kept only when `sameSnapshot` says
 * they agree, else read once more, and a second disagreement fails the read (`CaSnapshotMismatchError`). Two reads
 * at most, whatever made the first one repeat: a republish already spent the second read. The switch off is said
 * as `CaRecordsOffError`; any other failure is the request's own.
 */
export async function readConsistent<T>(read: () => Promise<T>, sameSnapshot: (answer: T) => boolean, signal: AbortSignal | undefined): Promise<T> {
  let reads = 0
  const counted = () => {
    reads += 1
    return read()
  }
  let first
  try {
    first = await readOnceMore(counted, signal)
  } catch (error) {
    throw error instanceof CaReadSpentError ? error : offOr(error, signal)
  }
  if (sameSnapshot(first)) return first
  if (reads > 1) throw new CaSnapshotMismatchError()
  // A mismatch: read once more, and that read is the last the adapter makes.
  const second = await secondRead(read, signal)
  if (sameSnapshot(second)) return second
  throw new CaSnapshotMismatchError()
}

/** What the API answered, on the first read or on the second. */
const causeOf = (error: unknown): unknown => (error instanceof CaReadSpentError ? error.cause : error)

/** Whether a failed read is the API's „none for this code" (NOT_FOUND or INVALID_INPUT and nothing else), on its first or second read. */
export function isMissingCode(error: unknown): boolean {
  const codes = codesOf(causeOf(error))
  return codes.length > 0 && codes.every((code) => code === 'NOT_FOUND' || code === 'INVALID_INPUT')
}

export interface WinnerContractAwardsRequest {
  readonly code: string
  /** A year's window; none for every year published. */
  readonly year: number | null
  readonly sort: CaSort
  readonly page: number
}

/** A code with no published awards is the API's NOT_FOUND: an answer, not a fault, so neither read reports it. */
const WINNER_NONE_CODES = ['NOT_FOUND'] as const

/** A winner's list as read: found, or none for the code — refused, unknown or not in the API's form, all alike. */
export type WinnerContractAwardsRead = { readonly kind: 'found'; readonly awards: WinnerContractAwards } | { readonly kind: 'missing' }

/**
 * A winner code's contract awards (KB0Z, owner 25 November 2026): only a code
 * the API shows and gates has them. Every refusal reads the same — the page
 * cannot tell, and does not say, whether the code won anything.
 */
export async function fetchWinnerContractAwards(request: WinnerContractAwardsRequest, signal?: AbortSignal): Promise<WinnerContractAwardsRead> {
  // Not a code the API takes: nothing is asked.
  if (!isCaWinnerCode(request.code)) return { kind: 'missing' }
  const window = request.year === null ? {} : { from: `${request.year}-01-01`, to: `${request.year}-12-31` }
  const variables = { winnerFiscalCode: request.code, ...window, sort: request.sort, page: request.page, pageSize: CA_PAGE_SIZE }
  const read = () =>
    graphqlQuery<unknown>(PROCUREMENT_WINNER_CONTRACT_AWARDS_QUERY, variables, { operationName: 'ProcurementWinnerContractAwards', auth: request.page > 1 ? 'gated' : 'none', expectedErrorCodes: WINNER_NONE_CODES, signal }).then((data) => winnerContractAwardsResponseSchema.parse(data))
  try {
    return { kind: 'found', awards: mapWinnerContractAwards(await readPair(read, signal)) }
  } catch (error) {
    // A refusal on the second read too (the gate moved between them): none, never the older half.
    if (!signal?.aborted && isMissingCode(error)) return { kind: 'missing' }
    throw error
  }
}

/**
 * One award's read, said as one of three: found (and whether the id asked
 * for was an earlier build's, so the page moves to the current one), missing
 * (no such award, or an id that is none), or outside the published window
 * (an award from before the floor, which exists and is not published yet).
 */
export type ContractAwardRead =
  | { readonly kind: 'found'; readonly award: ContractAward; readonly reanchored: boolean }
  | { readonly kind: 'missing' }
  /** `floor`: the release's first published award day, when the refusal names it (`extensions.floor`); null before it does. */
  | { readonly kind: 'outside'; readonly floor: string | null }

function isOutsideWindow(error: unknown): boolean {
  return error instanceof GraphQLRequestError && error.graphQLErrors.some((entry) => entry.extensions?.code === 'NOT_FOUND' && entry.extensions?.reason === 'OUTSIDE_PUBLISHED_WINDOW')
}

/** The floor an outside-window refusal names (`extensions.floor`, a calendar day), or null. */
function outsideFloorOf(error: unknown): string | null {
  if (!(error instanceof GraphQLRequestError)) return null
  for (const entry of error.graphQLErrors) {
    const floor = entry.extensions?.reason === 'OUTSIDE_PUBLISHED_WINDOW' ? entry.extensions.floor : undefined
    // A calendar day that exists („2018-13-01" and „2018-02-30" are none): the notice formats it.
    if (typeof floor !== 'string' || !/^\d{4}-\d{2}-\d{2}$/u.test(floor)) continue
    const day = new Date(`${floor}T00:00:00Z`)
    if (!Number.isNaN(day.getTime()) && day.toISOString().slice(0, 10) === floor) return floor
  }
  return null
}

/**
 * NOT_FOUND is this read's answer, not a fault: no such award (missing), or one before the published window
 * (outside), so the transport leaves a breadcrumb rather than report it. INVALID_INPUT, the other „missing", is
 * already a breadcrumb there.
 */
const AWARD_ANSWER_CODES = ['NOT_FOUND'] as const

/** The names may keep the award waiting no longer than this. */
const CPV_NAMES_DEADLINE_MS = 1_500
/** The most codes the API names in one read. */
const CPV_NAMES_MAX = 200

/** The codes' official names, by `cpvKey`. A failed or late read names none: the award stands without them. */
async function readCpvNames(codes: readonly (string | null)[], signal: AbortSignal | undefined): Promise<ReadonlyMap<string, DpLabel>> {
  const keys = [...new Set(codes.map(cpvKey))].filter((key) => key !== null)
  if (keys.length === 0) return new Map()
  try {
    const raw = await graphqlQuery<unknown>(PROCUREMENT_CPV_NAMES_QUERY, { codes: keys.slice(0, CPV_NAMES_MAX) }, { operationName: 'ProcurementCpvNames', signal: withDeadline(signal, CPV_NAMES_DEADLINE_MS) })
    return new Map(cpvNamesResponseSchema.parse(raw).names.map((name) => [name.cpvCode, { ro: name.labelRo, en: name.labelEn }]))
  } catch {
    throwIfCancelled(signal)
    return new Map()
  }
}

export async function fetchContractAward(id: string, signal?: AbortSignal): Promise<ContractAwardRead> {
  // Not an award's id: nothing is asked, as the API would refuse it.
  if (!isContractAwardId(id)) return { kind: 'missing' }
  let raw
  try {
    raw = contractAwardResponseSchema.parse(
      await readOnceMore(
        () => graphqlQuery<unknown>(PROCUREMENT_CONTRACT_AWARD_QUERY, { recordId: id }, { operationName: 'ProcurementContractAward', expectedErrorCodes: AWARD_ANSWER_CODES, signal }),
        signal,
      ),
    )
  } catch (error) {
    // Also when the data was republished under the first read and the second says it: an answer, not a failed read.
    if (!signal?.aborted && isOutsideWindow(causeOf(error))) return { kind: 'outside', floor: outsideFloorOf(causeOf(error)) }
    if (!signal?.aborted && isMissingCode(error)) return { kind: 'missing' }
    throw error instanceof CaReadSpentError ? error : offOr(error, signal)
  }
  // A lot with a title is said by it: only the others need their category's name.
  const cpvNames = await readCpvNames([raw.award.record, ...raw.award.lots.filter((lot) => !lot.title?.trim())].map((part) => part.cpvCode), signal)
  return { kind: 'found', award: mapContractAward(raw.award, cpvNames), reanchored: raw.award.reanchored || raw.award.record.recordId !== id }
}

export interface BuyerContractAwardTotalsRequest {
  readonly cui: string
  readonly from: string
  readonly to: string
}

/** The one request's client key, echoed back by the API. */
const TOTALS_REQUEST_ID = 'buyer-contract-awards'

/**
 * A buyer's contract-award money in the band's window (owner, 25 November
 * 2026): the money build's awarded, price-change and framework-ceiling
 * figures, each its own total. Its own read, apart from the counts and list,
 * so a totals failure leaves those standing.
 */
export async function fetchBuyerContractAwardTotals(request: BuyerContractAwardTotalsRequest, signal?: AbortSignal): Promise<BuyerContractAwardTotals> {
  const requests = [
    {
      id: TOTALS_REQUEST_ID,
      filters: { procurementKinds: ['contract_award'], buyerCode: request.cui, from: request.from, to: request.to },
      valueKinds: [...CA_TOTAL_KINDS],
    },
  ]
  let raw
  try {
    raw = contractAwardTotalsResponseSchema.parse(await graphqlQuery<unknown>(PROCUREMENT_CONTRACT_AWARD_TOTALS_QUERY, { requests }, { operationName: 'ProcurementContractAwardTotals', signal }))
  } catch (error) {
    throw !signal?.aborted && hasCode(error, 'SERVICE_UNAVAILABLE') ? new CaTotalsOffError() : error
  }
  const answer = raw.totals?.find((entry) => entry.id === TOTALS_REQUEST_ID)
  // A null field with no error, or no answer for the request: nothing to show, and never zero.
  if (!answer) throw new CaTotalsOffError()
  return mapBuyerContractAwardTotals(answer)
}
