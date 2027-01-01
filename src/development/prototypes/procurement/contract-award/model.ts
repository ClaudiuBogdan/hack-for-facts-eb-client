import { caWinnerLinkOf, type CaWinner, type ContractAward } from '@/features/procurement/lib/contract-award-model'
import { isCeiling, type AwardMark, type AwardRow, type Marks } from '../shared/award-rows'
import { placedMarks } from '../shared/mark-list'

/**
 * What stands around one award, as pure functions over what the API answers.
 *
 * A list is read to its first page (50, by value): later pages are a signed-in
 * reader's. A figure over a whole year is therefore said only when the year
 * fits that page; else the page says how many there are.
 */

/** The award's amount may stand in a ranking: published in lei, and not under review. */
export const isRankable = (award: Pick<ContractAward, 'amountLei' | 'underReview'>): boolean => award.amountLei !== null && award.amountLei > 0 && !award.underReview

export interface InstitutionYear {
  readonly year: number
  /** The year's records of the award's own population: contracts and orders, or framework agreements. */
  readonly total: number
  /** Up to a page of them, the largest; fewer than `total` when the year is longer. */
  readonly marks: readonly AwardMark[]
  /** The award's place among the ones drawn, by value; null when it is not one of them, or may not be ranked. */
  readonly rank: number | null
}

export function institutionYear({ id, year, marks }: { readonly id: string | null; readonly year: number; readonly marks: Marks }): InstitutionYear {
  return { year, total: marks.total, marks: marks.rows, rank: placedMarks(marks.rows).find(({ mark }) => mark.id === id)?.place ?? null }
}

/** A contract of the year, as its offers are counted. */
export interface OffersRow {
  readonly kind: string | null
  readonly offers: number | null
}

/** How many offers the institution's ordinary contracts of the year drew: one column per number, ten and more together. */
export interface OffersYear {
  readonly columns: readonly { readonly offers: number; readonly contracts: number }[]
  /** The contracts whose number is published: the ones the columns hold. */
  readonly known: number
  readonly single: number
}

export const OFFERS_LAST = 10

/**
 * Read only over a whole year and only for ordinary contracts: a call-off
 * often repeats its framework's number, and a framework's covers many lots.
 * Null when there is too little to compare with.
 */
export function offersYear({ rows, total, kind }: { readonly rows: readonly OffersRow[]; readonly total: number; readonly kind: string | null }): OffersYear | null {
  if (rows.length < total || kind !== 'ordinary') return null
  const known = rows.filter((row) => row.kind === 'ordinary' && row.offers !== null && row.offers > 0)
  if (known.length < 5) return null
  const columns = Array.from({ length: OFFERS_LAST }, (_, index) => ({
    offers: index + 1,
    contracts: known.filter((row) => Math.min(row.offers!, OFFERS_LAST) === index + 1).length,
  }))
  return { columns, known: known.length, single: columns[0]!.contracts }
}

/**
 * Every record of the award's notice, this one among them, apart by what they
 * are: the contracts and orders that count, once each, with their sum; the
 * framework agreements, whose ceilings are never added to them; and the ones
 * shown but in no sum (under review, or with no amount in lei).
 */
export interface NoticeRecords {
  readonly total: number
  /** Oldest first: the order in which a framework was drawn on. */
  readonly counted: readonly AwardRow[]
  readonly countedLei: number
  readonly frameworks: readonly AwardRow[]
  readonly uncounted: readonly AwardRow[]
}

const byDay = (a: AwardRow, b: AwardRow) => (a.day ?? '9').localeCompare(b.day ?? '9')

/** Null when the notice holds one record alone. */
export function noticeRecords(rows: readonly AwardRow[]): NoticeRecords | null {
  if (rows.length < 2) return null
  const sorted = [...rows].sort(byDay)
  const frameworks = sorted.filter((row) => isCeiling(row.kind)).sort((a, b) => (b.amount ?? 0) - (a.amount ?? 0))
  const awards = sorted.filter((row) => !isCeiling(row.kind))
  const counted = awards.filter((row) => row.counted && row.amount !== null)
  return { total: rows.length, counted, countedLei: counted.reduce((sum, row) => sum + row.amount!, 0), frameworks, uncounted: awards.filter((row) => !counted.includes(row)) }
}

/**
 * The room a framework leaves its orders, when the notice shows it: one
 * framework, nothing but orders beside it, and together no more than its
 * ceiling. Anything else (ordinary contracts in the same notice, several
 * frameworks) does not say which record came under which.
 */
export function frameworkRoom(notice: NoticeRecords): { readonly ceiling: number; readonly orders: readonly AwardRow[] } | null {
  const ceiling = notice.frameworks.length === 1 ? notice.frameworks[0]!.amount : null
  if (ceiling === null || ceiling <= 0 || notice.counted.length === 0 || notice.countedLei > ceiling) return null
  return [...notice.counted, ...notice.uncounted].every((row) => row.kind === 'call_off') ? { ceiling, orders: notice.counted } : null
}

/** The winners whose dealings with the institution may be read: the ones whose name leads to a supplier's page (D6). */
export function readableWinners(award: Pick<ContractAward, 'winners'>): readonly { readonly code: string; readonly winner: CaWinner }[] {
  return award.winners.flatMap((winner) => {
    const link = caWinnerLinkOf(winner.shown, winner.disclosed)
    return link?.to === 'supplier' ? [{ code: link.code, winner }] : []
  })
}

/** What one firm and the institution did in a year. */
export interface PairYear {
  readonly year: number
  readonly contracts: number
  readonly frameworks: number
  readonly direct: number
  /** Null when there are purchases and none has a counted value. */
  readonly directLei: number | null
}

export interface Pair extends Omit<PairYear, 'year'> {
  readonly years: readonly PairYear[]
}

export interface PairSeries {
  readonly answerability: string
  readonly points: readonly { readonly bucket: string; readonly value: string | null }[]
}

/**
 * Null when any of the counts is withheld: the API answers such a firm with no
 * points at all, which would read as „nothing". `all` counts frameworks too,
 * so the contracts are what is left of it.
 */
export function pairOf({ all, frameworks, direct, directLei, from, to }: { readonly all: PairSeries; readonly frameworks: PairSeries; readonly direct: PairSeries; readonly directLei: PairSeries; readonly from: number; readonly to: number }): Pair | null {
  if ([all, frameworks, direct, directLei].some((series) => series.answerability === 'abstained')) return null
  const at = (series: PairSeries, year: number) => series.points.find((point) => point.bucket.startsWith(String(year)))?.value ?? null
  const years = Array.from({ length: Math.max(0, to - from + 1) }, (_, index) => {
    const year = from + index
    const ceilings = Number(at(frameworks, year) ?? 0)
    const lei = at(directLei, year)
    return { year, contracts: Math.max(0, Number(at(all, year) ?? 0) - ceilings), frameworks: ceilings, direct: Number(at(direct, year) ?? 0), directLei: lei === null ? null : Number(lei) }
  })
  const sum = (key: 'contracts' | 'frameworks' | 'direct') => years.reduce((total, year) => total + year[key], 0)
  const lei = years.flatMap((year) => (year.directLei === null ? [] : [year.directLei]))
  return { years, contracts: sum('contracts'), frameworks: sum('frameworks'), direct: sum('direct'), directLei: lei.length === 0 ? null : lei.reduce((total, value) => total + value, 0) }
}

/** This award is all there is between the two: exactly one record, and no direct purchase. */
export const isOnlyRecord = (pair: Pair) => pair.contracts + pair.frameworks === 1 && pair.direct === 0

/** Whether the notice says the money is European. `none` only when every lot says no; null when some lot does not say and none says yes. */
export function euFunding(award: Pick<ContractAward, 'lots'>): { readonly kind: 'all' } | { readonly kind: 'none' } | { readonly kind: 'some'; readonly funded: number; readonly lots: number } | null {
  const funded = award.lots.filter((lot) => lot.euFunded === true).length
  if (award.lots.length === 0) return null
  if (funded === award.lots.length) return { kind: 'all' }
  if (funded > 0) return { kind: 'some', funded, lots: award.lots.length }
  return award.lots.every((lot) => lot.euFunded === false) ? { kind: 'none' } : null
}

/** SEAP's own name for the one lot of a contract that has none. */
const isImplicitLot = (title: string | null) => title === null || /^lot(ul)? implicit$/iu.test(title)

/** A contract in one unnamed lot has no lots to list: its text and estimate belong to the contract. */
export function onlyLot(award: Pick<ContractAward, 'lots'>): ContractAward['lots'][number] | null {
  const lot = award.lots.length === 1 ? award.lots[0]! : null
  return lot && isImplicitLot(lot.title) ? lot : null
}

/**
 * A long title in two: what is bought, up to its first pause, and the rest,
 * said quieter. A short title, or one with no pause to cut at, stays whole.
 */
export function splitTitle(title: string): { readonly main: string; readonly rest: string | null } {
  if (title.length <= 110) return { main: title, rest: null }
  for (const pause of title.matchAll(/[,;:]\s|\s[–-]\s/gu)) {
    if (pause.index < 40) continue
    if (pause.index > 160) break
    return { main: title.slice(0, pause.index), rest: title.slice(pause.index + pause[0].length).trim() }
  }
  return { main: title, rest: null }
}
