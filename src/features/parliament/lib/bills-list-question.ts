import type { BillCurrentLocation, BillSortBy, BillType, ParliamentBillsSearch } from '@/schemas/parliament'
import type { ParliamentBillsListSearch } from '@/schemas/parliament-search'
import type { BillStatus } from '../api/graphql/parliament-bills-list-queries'

/**
 * The bills list's question (`/parlament/proiecte`, design C "by stage", 9 Dec 2026), read from the address and
 * written back to it. Pure, for the page and its tests.
 *
 * The address keeps today's keys (`q`, `billLocation`, `billType`, `from`, `to`, `sortBy`, `page`, `pageSize`), so every
 * old link still opens. What the page offers is what the API tells apart:
 *
 * - **Five stages.** The API filters on five (`in_progress`, `promulgated`, `rejected`, `withdrawn`, `lapsed`). The
 *   old values `camera`, `senat`, `mediere` and `presedinte` were all sent as `in_progress`: any of them reads here as
 *   "În lucru", which writes `camera`.
 * - **Two initiators.** The API filters on `government` and `parliamentary`; the old `ordonanta` was sent as the first
 *   and `cetateni` as the second, and read so here.
 * - **Old pages keep their rows.** Before 9 Dec 2026 a page held 10 rows. The first page now opens with 25 and grows to
 *   100; past that the pages hold 100 and the address always says how many (`pageSize`). An old `?page=N` with no
 *   `pageSize` is read with 10, so it opens the rows it opened before; every `pageSize` in the address is kept as given.
 */

export type BillStage = 'lucru' | 'promulgat' | 'respins' | 'retras' | 'clasat'
export type BillInitiator = 'guvern' | 'parlamentar'

export const BILL_STAGES: readonly BillStage[] = ['lucru', 'promulgat', 'respins', 'retras', 'clasat']
export const BILL_INITIATORS: readonly BillInitiator[] = ['guvern', 'parlamentar']
export const BILL_SORTS: readonly BillSortBy[] = ['updated_desc', 'updated_asc', 'title_asc', 'title_desc']

/** The first page grows to the most a reader not signed in may read (100 rows); later pages hold 100. */
export const BILLS_PAGE_STEPS = [25, 50, 100] as const
const FIRST_PAGE_SIZE = BILLS_PAGE_STEPS[0]
/** A page's rows before 9 Dec 2026: the size of an old `?page=N` that names none. */
export const LEGACY_PAGE_SIZE = 10

/** The server's stage of each filter value. */
export const STAGE_STATUS: Readonly<Record<BillStage, BillStatus>> = {
  lucru: 'in_progress',
  promulgat: 'promulgated',
  respins: 'rejected',
  retras: 'withdrawn',
  clasat: 'lapsed',
}

/** What each stage writes in the address: today's value (`camera` is read by the API as in progress). */
const STAGE_TO_ADDRESS: Readonly<Record<BillStage, BillCurrentLocation>> = {
  lucru: 'camera',
  promulgat: 'promulgat',
  respins: 'respins',
  retras: 'retras',
  clasat: 'clasat',
}
const ADDRESS_TO_STAGE: Readonly<Record<BillCurrentLocation, BillStage>> = {
  camera: 'lucru',
  senat: 'lucru',
  mediere: 'lucru',
  presedinte: 'lucru',
  promulgat: 'promulgat',
  respins: 'respins',
  retras: 'retras',
  clasat: 'clasat',
}
const ADDRESS_TO_INITIATOR: Readonly<Record<BillType, BillInitiator>> = {
  guvern: 'guvern',
  ordonanta: 'guvern',
  parlamentar: 'parlamentar',
  cetateni: 'parlamentar',
}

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

/** The address as the list reads it (the route's schema has already dropped what it cannot read). */
export function readBillsQuestion(search: ParliamentBillsListSearch): BillsQuestion {
  const page = search.page ?? 1
  return {
    q: search.q?.trim() || undefined,
    stage: search.billLocation ? ADDRESS_TO_STAGE[search.billLocation] : undefined,
    initiator: search.billType ? ADDRESS_TO_INITIATOR[search.billType] : undefined,
    from: search.from,
    to: search.to,
    sort: search.sortBy ?? 'updated_desc',
    page,
    pageSize: search.pageSize ?? (page > 1 ? LEGACY_PAGE_SIZE : FIRST_PAGE_SIZE),
  }
}

/** The question as the bills read takes it; `page` lets a held later page be read as the first. */
export function billsReadSearch(question: BillsQuestion, page: number = question.page): ParliamentBillsSearch {
  return {
    ...(question.q ? { q: question.q } : {}),
    ...(question.stage ? { billLocation: STAGE_TO_ADDRESS[question.stage] } : {}),
    ...(question.initiator ? { billType: question.initiator } : {}),
    ...(question.from ? { from: question.from } : {}),
    ...(question.to ? { to: question.to } : {}),
    ...(question.sort === 'updated_desc' ? {} : { sortBy: question.sort }),
    page,
    pageSize: question.pageSize,
  }
}

/**
 * The address keys after a change, for the kit's address hook (`undefined` drops a key). Every change but a page move
 * returns to the first page at its first length. Nothing is written for the default view: no default value is ever
 * written out, so page one stays indexable. A later page always names its size, so it is never read as an old one.
 */
export function billsAddressPatch(question: BillsQuestion, patch: BillsPatch): Record<string, string | number | undefined> {
  const next = { ...question, ...patch }
  const movesPage = 'page' in patch || 'pageSize' in patch
  const page = movesPage ? (next.page ?? 1) : 1
  const pageSize = movesPage ? (next.pageSize ?? FIRST_PAGE_SIZE) : FIRST_PAGE_SIZE
  return {
    q: next.q?.trim() || undefined,
    billLocation: next.stage ? STAGE_TO_ADDRESS[next.stage] : undefined,
    billType: next.initiator,
    from: next.from,
    to: next.to,
    sortBy: next.sort === undefined || next.sort === 'updated_desc' ? undefined : next.sort,
    page: page > 1 ? page : undefined,
    pageSize: page > 1 || pageSize !== FIRST_PAGE_SIZE ? pageSize : undefined,
  }
}

/** The filters a reader set besides the stage (the tiles show the stage): what the "Filtre" button counts. */
export function sheetFilterCount(question: BillsQuestion): number {
  return Number(question.initiator !== undefined) + Number(question.from !== undefined || question.to !== undefined)
}

export function hasAnyFilter(question: BillsQuestion): boolean {
  return Boolean(question.q || question.stage || question.initiator || question.from || question.to)
}

export const NO_FILTERS: BillsPatch = { q: undefined, stage: undefined, initiator: undefined, from: undefined, to: undefined }

/** The next length of a growing first page, if any. */
export function nextPageStep(pageSize: number): number | undefined {
  return BILLS_PAGE_STEPS.find((step) => step > pageSize)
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
