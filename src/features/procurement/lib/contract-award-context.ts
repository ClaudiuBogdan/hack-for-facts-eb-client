import { placedMarks, type AwardMark, type AwardMarks } from './award-marks'
import { caWinnerLinkOf, type CaWinner, type ContractAward } from './contract-award-model'

/**
 * What stands around one contract award, as pure functions over what the API
 * answers: its place in the institution's year, the offers that year's
 * contracts drew, and what else the institution and its winners did together.
 *
 * A list is read to its first page (50, by value): later pages are a signed-in
 * reader's. A figure over a whole year is therefore said only when the year
 * fits that page; else the page says how many there are.
 */

/** A framework agreement: its amount is the most it may spend, never set beside an award. */
export const isFrameworkKind = (kind: string | null) => kind === 'framework_agreement'

/** The award's amount may stand in a ranking: published in lei, and not under review. */
export const isRankable = (award: Pick<ContractAward, 'amountLei' | 'underReview'>): boolean => award.amountLei !== null && award.amountLei > 0 && !award.underReview

/** The institution's code when it is an authority: a buyer that is a person, or of unknown kind, is never read by code. */
export function buyerCodeOf(award: Pick<ContractAward, 'buyer'>): string | null {
  return award.buyer?.kind === 'company' && award.buyer.authority ? award.buyer.code : null
}

/** The most winners the page's first sentence names; a larger group is listed whole further down. */
export const WINNERS_NAMED = 3

export const awardYearOf = (award: Pick<ContractAward, 'awardDay'>): number | null => (award.awardDay ? Number(award.awardDay.slice(0, 4)) : null)

/** The institution's year can be read: an authority, and a dated award. */
export const canReadYear = (award: Pick<ContractAward, 'buyer' | 'awardDay'>): boolean => buyerCodeOf(award) !== null && award.awardDay !== null

export interface InstitutionYear {
  readonly year: number
  /** The year's records of the award's own population: contracts and orders, or framework agreements. */
  readonly total: number
  /** Up to a page of them, the largest; fewer than `total` when the year is longer. */
  readonly marks: readonly AwardMark[]
  /** The award's place among the ones drawn, by value; null when it is not one of them, or may not be ranked. */
  readonly rank: number | null
}

export function institutionYear({ id, year, marks }: { readonly id: string | null; readonly year: number; readonly marks: AwardMarks }): InstitutionYear {
  return { year, total: marks.total, marks: marks.rows, rank: placedMarks(marks.rows).find(({ mark }) => mark.id === id)?.place ?? null }
}

// ─────────────────────────────────────────────────────────── offers ──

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
/** Fewer contracts than this compare nothing. */
const OFFERS_FROM = 5

/**
 * Read only over a whole year and only for ordinary contracts: a call-off
 * often repeats its framework's number, and a framework's covers many lots.
 */
export function offersYear({ rows, total, kind }: { readonly rows: readonly OffersRow[]; readonly total: number; readonly kind: string | null }): OffersYear | null {
  if (rows.length < total || kind !== 'ordinary') return null
  const known = rows.flatMap((row) => (row.kind === 'ordinary' && row.offers !== null && row.offers > 0 ? [Math.min(row.offers, OFFERS_LAST)] : []))
  if (known.length < OFFERS_FROM) return null
  const columns = Array.from({ length: OFFERS_LAST }, (_, index) => ({ offers: index + 1, contracts: known.filter((offers) => offers === index + 1).length }))
  return { columns, known: known.length, single: columns[0]!.contracts }
}

// ───────────────────────────────────────────── the institution and a firm ──

/** The winners whose dealings with the institution may be read: the ones whose name leads to a supplier's page (D6). */
export function readableWinners(award: Pick<ContractAward, 'winners'>): readonly { readonly code: string; readonly winner: CaWinner }[] {
  return award.winners.flatMap((winner) => {
    const link = caWinnerLinkOf(winner.shown, winner.disclosed)
    return link?.to === 'supplier' ? [{ code: link.code, winner }] : []
  })
}

/** The dealings can be read: an authority, a winner the supplier pages show, and a dated award, as the years hold no other. */
export const canReadPairs = (award: Pick<ContractAward, 'buyer' | 'winners' | 'awardDay'>): boolean => canReadYear(award) && readableWinners(award).length > 0

/** What one firm and the institution did in a year. */
export interface PairYear {
  readonly year: number
  readonly contracts: number
  readonly frameworks: number
  /** The direct purchases that count: the ones whose lei the year holds. */
  readonly direct: number
  /** Null when no purchase of the year has a counted value. */
  readonly directLei: number | null
}

export interface Pair extends Omit<PairYear, 'year'> {
  readonly years: readonly PairYear[]
}

export interface PairSeries {
  /** The analysis answers for the scope; not so for a firm whose figures it does not give. */
  readonly answered: boolean
  readonly points: readonly { readonly bucket: string; readonly value: number | null }[]
}

/**
 * Null when any of the counts is not answered: the API then sends no points at
 * all, which would read as „nothing". `all` counts frameworks too, so the
 * contracts are what is left of it.
 */
export function pairOf({
  all,
  frameworks,
  direct,
  directLei,
  from,
  to,
}: {
  readonly all: PairSeries
  readonly frameworks: PairSeries
  readonly direct: PairSeries
  readonly directLei: PairSeries
  readonly from: number
  readonly to: number
}): Pair | null {
  if ([all, frameworks, direct, directLei].some((series) => !series.answered)) return null
  const at = (series: PairSeries, year: number) => series.points.find((point) => point.bucket.startsWith(String(year)))?.value ?? null
  const years = Array.from({ length: Math.max(0, to - from + 1) }, (_, index): PairYear => {
    const year = from + index
    const ceilings = at(frameworks, year) ?? 0
    return { year, contracts: Math.max(0, (at(all, year) ?? 0) - ceilings), frameworks: ceilings, direct: at(direct, year) ?? 0, directLei: at(directLei, year) }
  })
  const sum = (key: 'contracts' | 'frameworks' | 'direct') => years.reduce((total, year) => total + year[key], 0)
  const lei = years.flatMap((year) => (year.directLei === null ? [] : [year.directLei]))
  return {
    years,
    contracts: sum('contracts'),
    frameworks: sum('frameworks'),
    direct: sum('direct'),
    directLei: lei.length === 0 ? null : lei.reduce((total, value) => total + value, 0),
  }
}

/** This award is all there is between the two: exactly one record, and no direct purchase. */
export const isOnlyRecord = (pair: Pair): boolean => pair.contracts + pair.frameworks === 1 && pair.direct === 0

// ──────────────────────────────────────────────────────── the notice ──

/** Whether the notice says the money is European. `none` only when every lot says no; null when some lot does not say and none says yes. */
export type EuFunding = { readonly kind: 'all' } | { readonly kind: 'none' } | { readonly kind: 'some'; readonly funded: number; readonly lots: number }

export function euFunding(award: Pick<ContractAward, 'lots'>): EuFunding | null {
  const funded = award.lots.filter((lot) => lot.euFunded === true).length
  if (award.lots.length === 0) return null
  if (funded === award.lots.length) return { kind: 'all' }
  if (funded > 0) return { kind: 'some', funded, lots: award.lots.length }
  return award.lots.every((lot) => lot.euFunded === false) ? { kind: 'none' } : null
}

/** SEAP's own name for the one lot of a contract that has none. */
const isImplicitLot = (title: string | null) => title === null || /^lot(ul)? implicit$/iu.test(title)

const sameWords = (a: string, b: string) => a.replace(/\s+/gu, ' ').trim().toLowerCase() === b.replace(/\s+/gu, ' ').trim().toLowerCase()

/** The notice's description, unless it only repeats the title the page opens with. */
export function descriptionOf(award: Pick<ContractAward, 'title' | 'description'>): string | null {
  if (!award.description) return null
  return award.title && sameWords(award.title, award.description) ? null : award.description
}

/** The notice says in words what was bought: a description of its own, or lots. */
export function hasBoughtText(award: Pick<ContractAward, 'title' | 'description' | 'lots'>): boolean {
  const only = onlyLot(award)
  return descriptionOf(award) !== null || (only ? Boolean(only.description) : award.lots.length > 0)
}

/** A contract in one unnamed lot has no lots to list: its text and estimate belong to the contract. A cancelled lot is always listed, with that word. */
export function onlyLot(award: Pick<ContractAward, 'lots'>): ContractAward['lots'][number] | null {
  const lot = award.lots.length === 1 ? award.lots[0]! : null
  return lot && isImplicitLot(lot.title) && !lot.cancelled ? lot : null
}

/** Past this length a title takes half a screen; it is cut only at a comma or a semicolon between these two. */
const TITLE_LONG = 110
const PAUSE_FROM = 40
const PAUSE_TO = 160

/** Whether a text leaves a quotation open. SEAP's titles pair the marks in every way, so only their number tells. */
const opensQuotation = (text: string): boolean => (text.match(/[„“”"«»]/gu)?.length ?? 0) % 2 === 1

/**
 * A long title in two: what is bought, up to its first comma or semicolon, and
 * the rest, said quieter. A dash joins the ends of a road or a period, and a
 * colon announces the object itself: neither is a place to cut, nor is a pause
 * inside a quotation. A short title, or one with no such pause, stays whole.
 */
export function splitTitle(title: string): { readonly main: string; readonly rest: string | null } {
  // A mark without its pair (an inch sign, a quotation never closed): where one is open cannot be told.
  if (title.length <= TITLE_LONG || opensQuotation(title)) return { main: title, rest: null }
  for (const pause of title.matchAll(/[,;]\s/gu)) {
    if (pause.index < PAUSE_FROM) continue
    if (pause.index > PAUSE_TO) break
    const main = title.slice(0, pause.index)
    if (opensQuotation(main)) continue
    return { main, rest: title.slice(pause.index + pause[0].length).trim() }
  }
  return { main: title, rest: null }
}
