import { useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { useHoldLaterPage, usePagingGate, type PagingGateState } from '@/components/auth/use-paging-gate'
import { useParliamentBills } from '@/features/parliament/hooks/use-parliament-data'
import { countedNoun, formatParliamentTotal } from '@/features/parliament/lib/list-surface-theme'
import { isAuthRequired } from '@/lib/api/auth-required'
import type { BillCurrentLocation, BillSortBy, BillType, ParliamentBillList, ParliamentBillsSearch } from '@/schemas/parliament'
import { useTabSearch } from './tabs.shared'

/**
 * The bills list's question, read from the address and written back to it, and the one read that answers it.
 *
 * The address keeps today's keys (`q`, `billLocation`, `billType`, `from`, `to`, `sortBy`, `page`, `pageSize`), so
 * the real route needs no new search key and every old link still opens. What changes is what the page offers:
 *
 * - **Five stages, not eight.** The API filters on five (`in_progress`, `promulgated`, `rejected`, `withdrawn`,
 *   `lapsed`). Today's eight options send `camera`, `senat`, `mediere` and `presedinte` as the same `in_progress`,
 *   so four of them return the same list. Any of the four reads here as "În lucru".
 * - **Two initiators, not four.** The API filters on `government` and `parliamentary`; today's `ordonanta` is sent
 *   as the first and `cetateni` as the second.
 */

export type BillStage = 'lucru' | 'promulgat' | 'respins' | 'retras' | 'clasat'
export type BillInitiator = 'guvern' | 'parlamentar'

export const STAGES: readonly BillStage[] = ['lucru', 'promulgat', 'respins', 'retras', 'clasat']
export const INITIATORS: readonly BillInitiator[] = ['guvern', 'parlamentar']
export const SORTS: readonly BillSortBy[] = ['updated_desc', 'updated_asc', 'title_asc', 'title_desc']

/** The plural names a filter shows, and the one-word state a chip or a tile shows. */
export const STAGE_LABEL: Readonly<Record<BillStage, string>> = {
  lucru: 'În lucru',
  promulgat: 'Legi',
  respins: 'Respinse',
  retras: 'Retrase',
  clasat: 'Clasate',
}
/** What each stage means, in the API's own partition. */
export const STAGE_MEANING: Readonly<Record<BillStage, string>> = {
  lucru: 'încă în procedură: la comisii, în plen, la cealaltă Cameră sau la promulgare',
  promulgat: 'au devenit lege',
  respins: 'respinse de Parlament',
  retras: 'retrase de inițiator',
  clasat: 'procedură legislativă încetată',
}
export const INITIATOR_LABEL: Readonly<Record<BillInitiator, string>> = {
  guvern: 'Guvern',
  parlamentar: 'Parlamentari',
}
export const SORT_LABEL: Readonly<Record<BillSortBy, string>> = {
  updated_desc: 'Cele mai recente',
  updated_asc: 'Cele mai vechi',
  title_asc: 'Titlu (A–Z)',
  title_desc: 'Titlu (Z–A)',
}

// What each stage writes in the address: today's value. "În lucru" writes `camera`, which the API reads as in progress.
const STAGE_TO_ADDRESS: Readonly<Record<BillStage, BillCurrentLocation>> = { lucru: 'camera', promulgat: 'promulgat', respins: 'respins', retras: 'retras', clasat: 'clasat' }
const ADDRESS_TO_STAGE: Readonly<Record<string, BillStage>> = {
  camera: 'lucru',
  senat: 'lucru',
  mediere: 'lucru',
  presedinte: 'lucru',
  promulgat: 'promulgat',
  respins: 'respins',
  retras: 'retras',
  clasat: 'clasat',
}
const ADDRESS_TO_INITIATOR: Readonly<Record<string, BillInitiator>> = { guvern: 'guvern', ordonanta: 'guvern', parlamentar: 'parlamentar', cetateni: 'parlamentar' }

/** The first page grows to the most an anonymous reader may read (100 rows), then the list goes on in pages of 100. */
export const PAGE_STEPS = [25, 50, 100] as const
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/

export type BillsQuestion = {
  readonly q: string | undefined
  readonly stage: BillStage | undefined
  readonly initiator: BillInitiator | undefined
  readonly from: string | undefined
  readonly to: string | undefined
  readonly sort: BillSortBy
  readonly page: number
  readonly pageSize: number
}

export type BillsPatch = Partial<{ readonly [Key in keyof BillsQuestion]: BillsQuestion[Key] | undefined }>

/** Reads the address; anything unreadable falls back to the default view (every bill, latest first). */
export function useBillsQuestion(): BillsQuestion {
  const search = useTabSearch()
  const page = Number(search.page)
  const pageSize = Number(search.pageSize)
  return {
    q: search.q?.trim() || undefined,
    stage: search.billLocation ? ADDRESS_TO_STAGE[search.billLocation] : undefined,
    initiator: search.billType ? ADDRESS_TO_INITIATOR[search.billType] : undefined,
    from: search.from && ISO_DAY.test(search.from) ? search.from : undefined,
    to: search.to && ISO_DAY.test(search.to) ? search.to : undefined,
    sort: SORTS.find((sort) => sort === search.sortBy) ?? 'updated_desc',
    page: Number.isInteger(page) && page > 1 ? page : 1,
    pageSize: PAGE_STEPS.find((step) => step === pageSize) ?? PAGE_STEPS[0],
  }
}

/** The question as today's hook takes it. Nothing of the prototype's own (the variant key) reaches the read. */
export function toBillsSearch(question: BillsQuestion, page = question.page, pageSize = question.pageSize): ParliamentBillsSearch {
  return {
    tab: 'proiecte',
    ...(question.q ? { q: question.q } : {}),
    ...(question.stage ? { billLocation: STAGE_TO_ADDRESS[question.stage] } : {}),
    ...(question.initiator ? { billType: question.initiator satisfies BillType } : {}),
    ...(question.from ? { from: question.from } : {}),
    ...(question.to ? { to: question.to } : {}),
    ...(question.sort === 'updated_desc' ? {} : { sortBy: question.sort }),
    page,
    pageSize,
  }
}

/**
 * Writes a change to the address, in place (no history entry, the scroll kept): a filter is a state of one page.
 * Every change but a page move returns to the first page, at the first page's shortest length.
 */
export function useBillsChange(): (patch: BillsPatch) => void {
  const navigate = useNavigate()
  const question = useBillsQuestion()
  return (patch) => {
    const next = { ...question, ...patch }
    const movesPage = 'page' in patch || 'pageSize' in patch
    const page = movesPage ? next.page : 1
    const pageSize = movesPage ? next.pageSize : PAGE_STEPS[0]
    const address: Record<string, string | number | undefined> = {
      q: next.q || undefined,
      billLocation: next.stage ? STAGE_TO_ADDRESS[next.stage] : undefined,
      billType: next.initiator,
      from: next.from,
      to: next.to,
      sortBy: next.sort === 'updated_desc' ? undefined : next.sort,
      // A number, not text: the router writes a numeric string as JSON (`page=%222%22`).
      page: page && page > 1 ? page : undefined,
      pageSize: pageSize && pageSize !== PAGE_STEPS[0] ? pageSize : undefined,
    }
    void navigate({ to: '.', search: ((previous: Record<string, unknown>) => ({ ...previous, ...address })) as never, replace: true, resetScroll: false })
  }
}

/** The filters a reader set (the search field's words and the order are not counted, as today). */
export function activeFilterCount(question: BillsQuestion): number {
  return Number(question.stage !== undefined) + Number(question.initiator !== undefined) + Number(question.from !== undefined || question.to !== undefined)
}

export const NO_FILTERS: BillsPatch = { q: undefined, stage: undefined, initiator: undefined, from: undefined, to: undefined }

export type BillsRead = {
  /** The rows on screen: the answer, or the last answer while the next one is read (then `stale`). */
  readonly data: ParliamentBillList | undefined
  readonly stale: boolean
  readonly pending: boolean
  readonly failed: boolean
  /** A later page the API refused, with no rows to show: signing in brings it, a retry does not. */
  readonly refused: boolean
  readonly gate: PagingGateState
  readonly retry: () => void
}

/**
 * The list's one read, as today's page makes it: an anonymous reader is held on the first page (owner,
 * 1 December 2026), a later page is asked for only once the reader is known to be signed in.
 *
 * The last answer stays on screen while the next one is read, so a filter does not empty the page and move it.
 */
export function useBillsRead(question: BillsQuestion): BillsRead {
  const hold = useHoldLaterPage(question.page > 1)
  const { data, isLoading, isError, error, refetch } = useParliamentBills(toBillsSearch(question, hold ? 1 : question.page))
  const gate = usePagingGate({ hasMore: data !== undefined && data.page < data.totalPages, error })
  const [last, setLast] = useState(data)
  if (data !== undefined && data !== last) setLast(data)
  const refused = isError && isAuthRequired(error) && data === undefined
  const failed = isError && !isAuthRequired(error)
  return {
    data: data ?? (failed || refused ? undefined : last),
    stale: data === undefined && last !== undefined && isLoading,
    pending: isLoading && last === undefined,
    failed,
    refused,
    gate,
    retry: () => void refetch(),
  }
}

/** "3.353 de proiecte", "peste 10.000 de proiecte": a capped total is said as what it is. */
export function billsCountText(total: number, estimated: boolean | undefined): string {
  return `${formatParliamentTotal(total, estimated)} ${countedNoun(total, 'proiect', 'proiecte')}`
}

/**
 * A bill with no published date is given 1 January of its year by the data layer, and a real 1 January reads the
 * same. Until the data layer keeps the two apart, such a date is not printed (as on the main page).
 */
export function billDay(lastUpdatedAt: string): string | null {
  return /^\d{4}-01-01T00:00:00\+03:00$/.test(lastUpdatedAt) ? null : lastUpdatedAt.slice(0, 10)
}

const SHORT_DAY = new Intl.DateTimeFormat('ro-RO', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
const LONG_DAY = new Intl.DateTimeFormat('ro-RO', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
const MONTH_NAME = new Intl.DateTimeFormat('ro-RO', { month: 'long', year: 'numeric', timeZone: 'UTC' })

/** `2026-12-07` → `7 dec. 2026`: a date-only value, printed as the day it names on the server and in every browser. */
export function shortDay(day: string): string {
  return SHORT_DAY.format(new Date(`${day}T00:00:00Z`))
}

export function longDay(day: string): string {
  return LONG_DAY.format(new Date(`${day}T00:00:00Z`))
}

/** From the 1st to the last day of one month: the day after `to` is in the next month. */
export function isWholeMonth(from: string | undefined, to: string | undefined): boolean {
  return from !== undefined && to !== undefined && from.endsWith('-01') && from.slice(0, 7) === to.slice(0, 7) && daysBefore(to, -1).slice(0, 7) !== to.slice(0, 7)
}

/** The period as a chip says it: one day, a range, or an open end. */
export function periodText(from: string | undefined, to: string | undefined): string | null {
  if (!from && !to) return null
  if (from && to && from === to) return shortDay(from)
  // A whole year or a whole month reads as its name.
  if (from && to && from.endsWith('-01-01') && to === `${from.slice(0, 4)}-12-31`) return from.slice(0, 4)
  if (from && isWholeMonth(from, to)) return MONTH_NAME.format(new Date(`${from}T00:00:00Z`))
  return `${from ? shortDay(from) : 'început'} – ${to ? shortDay(to) : 'prezent'}`
}

/** Today, as a date-only value in Romania's calendar. Called from a click, never during render. */
export function todayInRomania(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Bucharest' }).format(new Date())
}

/** `days` before a date-only value. */
export function daysBefore(day: string, days: number): string {
  const date = new Date(`${day}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() - days)
  return date.toISOString().slice(0, 10)
}
