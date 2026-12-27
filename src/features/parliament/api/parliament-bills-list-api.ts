import type { z } from 'zod'
import { graphqlQuery } from '@/lib/graphql/graphql-client'
import type { ParliamentBillSummary, ParliamentBillsSearch } from '@/schemas/parliament'
import { isParliamentMockEnabled } from '../lib/mock-mode'
import { buildBillsFilter, buildBillsSort, type ParliamentBillsFilterInput } from './graphql/parliament-filters'
import { mapBillSummary } from './graphql/parliament-mappers'
import {
  PARLIAMENT_BILL_STATUS_COUNTS_QUERY,
  PARLIAMENT_BILLS_LIST_QUERY,
  parliamentBillsListResponseSchema,
  parliamentBillStatusCountsResponseSchema,
  type BillInitiativeKind,
  type BillStatus,
  type rawBillsListRowSchema,
} from './graphql/parliament-bills-list-queries'
import { serverReadSignal } from './server-read-deadline'

/**
 * The bills list's reads (`/parlament/proiecte`): a page of rows with their stage and initiator, and the exact count
 * of bills in each stage under the same filter. Live by default; in mock mode both are made from the bill fixtures.
 */

export type ParliamentBillsListRow = ParliamentBillSummary & {
  /** The stage, as the server serves it (`ParliamentBill.status`): the same value the filter and the counts use. */
  readonly status: BillStatus
  /** Who initiated the bill, as OUR classification; `unknown` where the data gives no signal. */
  readonly initiativeKind: BillInitiativeKind
  /** The rule behind `initiativeKind` (`cdep_tip_initiativa_prefix`, `initiators:guvern`, …), when served. */
  readonly initiativeKindMethod?: string
  /** The stage in the source's own words (`la comisii`, `Lege 216/2026`), only when the source wrote it. */
  readonly sourceStatusText?: string
}

export type ParliamentBillsListPage = {
  readonly bills: readonly ParliamentBillsListRow[]
  readonly total: number
  /** The total is a lower bound (the API counts up to 10,000). */
  readonly totalEstimated: boolean
  readonly page: number
  readonly pageSize: number
  readonly totalPages: number
}

/** Exact counts per stage, and their sum. */
export type ParliamentBillStatusCounts = Readonly<Record<BillStatus, number>> & { readonly total: number }

/** The page size of a read that names none: today's list read pages of 10 before 9 Dec 2026. */
const DEFAULT_PAGE_SIZE = 10

/** One served row: the summary every bill surface shares, plus the stage and the initiator. */
export function mapBillsListRow(raw: z.output<typeof rawBillsListRowSchema>): ParliamentBillsListRow {
  return {
    ...mapBillSummary(raw),
    status: raw.status,
    initiativeKind: raw.initiativeKind,
    ...(raw.initiativeKindMethod?.trim() ? { initiativeKindMethod: raw.initiativeKindMethod.trim() } : {}),
    ...(raw.statusText?.trim() ? { sourceStatusText: raw.statusText.trim() } : {}),
  }
}

/**
 * The list's filter: the shared bills filter, the stage written as the server's list form (`status: { in: [...] }`).
 * `withStage: false` leaves the stage out (the counts ignore it anyway, and without it their answer is shared by every
 * stage tile).
 */
export function buildBillsListFilter(search: ParliamentBillsSearch, { withStage = true }: { readonly withStage?: boolean } = {}) {
  const { status, ...rest }: ParliamentBillsFilterInput = buildBillsFilter(search)
  return status && withStage ? { ...rest, status: { in: [status.eq] } } : rest
}

export async function fetchParliamentBillsList(search: ParliamentBillsSearch, signal: AbortSignal | undefined = serverReadSignal()): Promise<ParliamentBillsListPage> {
  if (isParliamentMockEnabled()) return fetchBillsListMock(search)
  const pageSize = search.pageSize ?? DEFAULT_PAGE_SIZE
  const page = Math.max(1, search.page ?? 1)
  const data = await graphqlQuery<unknown>(
    PARLIAMENT_BILLS_LIST_QUERY,
    { filter: buildBillsListFilter(search), sort: buildBillsSort(search), page, pageSize },
    // A later page needs a signed-in reader (owner, 1 December 2026).
    { operationName: 'parliamentBillsList', auth: page > 1 ? 'gated' : 'none', signal },
  )
  const { total, totalEstimated, bills } = parliamentBillsListResponseSchema.parse(data).parliamentBills
  // With a capped count the next full page can be discovered one page at a time.
  const countedPages = Math.max(1, Math.ceil(total / pageSize))
  const totalPages = totalEstimated ? Math.max(countedPages, page + Number(bills.length === pageSize)) : countedPages
  return {
    bills: bills.map(mapBillsListRow),
    total,
    totalEstimated,
    page: totalEstimated ? page : Math.min(page, totalPages),
    pageSize,
    totalPages,
  }
}

/** The counts per stage under the list's filter; `null` when the API does not serve them. */
export async function fetchParliamentBillStatusCounts(search: ParliamentBillsSearch, signal: AbortSignal | undefined = serverReadSignal()): Promise<ParliamentBillStatusCounts | null> {
  if (isParliamentMockEnabled()) return fetchStatusCountsMock(search)
  const data = await graphqlQuery<unknown>(
    PARLIAMENT_BILL_STATUS_COUNTS_QUERY,
    { filter: buildBillsListFilter(search, { withStage: false }) },
    { operationName: 'parliamentBillStatusCounts', signal },
  )
  const counts = parliamentBillStatusCountsResponseSchema.parse(data).parliamentBillStatusCounts
  if (!counts) return null
  return {
    total: counts.total,
    in_progress: counts.inProgress,
    promulgated: counts.promulgated,
    rejected: counts.rejected,
    withdrawn: counts.withdrawn,
    lapsed: counts.lapsed,
    unknown: counts.unknown,
  }
}

// ── mock mode: the bill fixtures, their stage and initiator read off the fixture's own fields ──

const loadParliamentMocks = () => import('./parliament-api.mock')

function mockStatus(bill: ParliamentBillSummary): BillStatus {
  switch (bill.currentLocation) {
    case 'promulgat':
      return 'promulgated'
    case 'respins':
      return 'rejected'
    case 'retras':
      return 'withdrawn'
    case 'clasat':
      return 'lapsed'
    default:
      return 'in_progress'
  }
}

function mockRow(bill: ParliamentBillSummary): ParliamentBillsListRow {
  const initiativeKind: BillInitiativeKind = bill.billType === 'guvern' || bill.billType === 'ordonanta' ? 'government' : 'parliamentary'
  return { ...bill, status: mockStatus(bill), initiativeKind }
}

async function fetchBillsListMock(search: ParliamentBillsSearch): Promise<ParliamentBillsListPage> {
  const { fetchParliamentBillsMock } = await loadParliamentMocks()
  const list = await fetchParliamentBillsMock(search)
  return { ...list, bills: list.bills.map(mockRow), totalEstimated: list.totalEstimated ?? false }
}

async function fetchStatusCountsMock(search: ParliamentBillsSearch): Promise<ParliamentBillStatusCounts> {
  const { fetchParliamentBillsMock } = await loadParliamentMocks()
  const all = await fetchParliamentBillsMock({ ...search, billLocation: undefined, page: 1, pageSize: Number.MAX_SAFE_INTEGER })
  const counts: Record<BillStatus, number> = { in_progress: 0, promulgated: 0, rejected: 0, withdrawn: 0, lapsed: 0, unknown: 0 }
  for (const bill of all.bills) counts[mockStatus(bill)] += 1
  return { ...counts, total: all.bills.length }
}
