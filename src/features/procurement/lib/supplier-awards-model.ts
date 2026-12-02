import type { RawSupplierAwardCounts, RawSupplierAwardRow, RawSupplierAwardTotal } from '../api/graphql/procurement-supplier-award-queries'
import { CA_TOTAL_KINDS, caBuyerShown, caPartyLabel, caWinnerLinkOf, caWinnerShown, type CaTotalFigure, type CaServedText } from './contract-award-model'
import { readerCategories, type CategoryFigure } from './home-categories'
import type { YearPoint } from './home-model'
import type { CountyFigureRow } from './profile-model'

/**
 * A supplier's contract awards as its page shows them (PROC-KB0Z step 1),
 * from procurement v3: counts from the winner summaries, the rest from the
 * period's largest awards as read (at most a hundred).
 *
 * - A joint award is one the API serves with more than one winner
 *   (`winnerCount`): no scan of other records guesses it.
 * - Buyers, categories and counties count the awards read. When those are
 *   all the period's, the page says so; else it says they are the largest.
 * - No money is added up here: the page's money is the money build's, one
 *   figure per value kind (`SupplierAwardTotals`), as on the buyer's page.
 * - The window's floor is the API's (`window.floor`), never a year written
 *   here: a year before it is not published, never „none".
 */

export interface SupplierAwardParty {
  /** As the page writes it (a name, a masked name, a code, or that none is given). */
  readonly label: string
  /** The code the API serves with it; null for a winner it gives none (withheld, unidentified). */
  readonly code: string | null
  /** The page it opens, when the API's display rules allow one. */
  readonly link: { readonly to: 'supplier' | 'winner' | 'buyer'; readonly code: string } | null
  /** What tells a partner apart from another: its code, or a named foreign winner's country and name; null for neither. */
  readonly key?: string | null
}

export interface SupplierAwardRecord {
  readonly recordId: string
  readonly day: string | null
  readonly title: string | null
  readonly cpvCode: string | null
  /** Lei as served; null when the record carries none. */
  readonly amountLei: number | null
  /** `framework_ceiling`: the most an agreement may spend, not an award. */
  readonly valueKind: string
  readonly buyer: SupplierAwardParty | null
  /** The other winners on a joint award, in the API's order. */
  readonly partners: readonly SupplierAwardParty[]
  /** Winners on the award, the firm included. */
  readonly winnerCount: number
}

export interface AwardPartner {
  readonly key: string
  readonly label: string
  readonly link: SupplierAwardParty['link']
  /** Awards read that it shares with the firm. */
  readonly contracts: number
  /** The buyers of those awards, as written. */
  readonly buyers: readonly string[]
}

export interface AwardClientRow {
  readonly code: string
  readonly label: string
  readonly authority: boolean
  readonly count: number
  /** Of the awards read. */
  readonly share: number
}

export interface ContractPicture {
  /** The period's awards (the winner summary's count, dated in the window). */
  readonly count: number
  /** Of them, with a value. */
  readonly valued: number
  /** Under identity review: listed, kept out of market totals. */
  readonly identityReview: number
  /** The firm's awards with no award day, which no period counts. */
  readonly undated: number
  /** Awards read (the largest first). */
  readonly scanned: number
  /** Whether every award of the period was read: the lists below are then the period's, else its largest. */
  readonly complete: boolean
  /** Awards read that were won with other winners. */
  readonly together: number
  readonly partners: readonly AwardPartner[]
  readonly clients: readonly AwardClientRow[]
  /** Distinct buyers of the awards read. */
  readonly buyers: number
  /** The largest valued awards, at most `SUPPLIER_LARGEST_AWARDS`. */
  readonly largest: readonly SupplierAwardRecord[]
  /** By count; no value (the money is the build's). */
  readonly categories: readonly CategoryFigure[]
  readonly counties: readonly CountyFigureRow[]
}

export interface SupplierAwards {
  /** The window the API answered: its floor, and the asked start raised to it. */
  readonly window: { readonly floor: string; readonly from: string; readonly to: string | null }
  /** The whole period lies before the floor: nothing in it is published. */
  readonly beforeFloor: boolean
  /** The period starts before the floor: its awards count from the floor. */
  readonly clipped: boolean
  /** The list reaches row 10,000 at most and the period holds more. */
  readonly depthLimited: boolean
  readonly picture: ContractPicture
  /** Per year, oldest first; a year before the floor, or the year in progress without a cutoff, is not counted. */
  readonly years: readonly YearPoint[]
  /** The read's snapshot. */
  readonly dataAsOf: string
  /**
   * A later page of awards not read: held back for a reader not signed in, or refused by the API (owner, 1 December
   * 2026). The picture is then the first page's. Absent when nothing was held back.
   */
  readonly pastFirstPage?: 'held' | 'refused'
}

/** The largest awards the page lists. */
export const SUPPLIER_LARGEST_AWARDS = 8

/** Lei as served (decimal text); null when absent or unreadable. */
function lei(value: string | null): number | null {
  if (value === null) return null
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : null
}

function buyerOf(row: RawSupplierAwardRow): SupplierAwardParty | null {
  if (!row.buyer) return null
  const shown = caBuyerShown(row.buyer)
  return { label: caPartyLabel(shown, 'buyer'), code: row.buyer.fiscalCode, link: shown.authority ? { to: 'buyer', code: row.buyer.fiscalCode } : null }
}

function partnersOf(cui: string, row: RawSupplierAwardRow): readonly SupplierAwardParty[] {
  return row.winners
    .filter((winner) => winner.fiscalCode !== cui)
    .map((winner) => {
      const shown = caWinnerShown(winner)
      // A named foreign winner (PROC-7MDE) has no code: its country and published name tell it apart, as plain text.
      const key = winner.fiscalCode ?? (shown.kind === 'foreign' && shown.name ? `foreign:${shown.country ?? ''}:${shown.name}` : null)
      return { label: caPartyLabel(shown), code: winner.fiscalCode, key, link: caWinnerLinkOf(shown, winner.disclosed) }
    })
}

export function supplierAwardRecordOf(cui: string, row: RawSupplierAwardRow): SupplierAwardRecord {
  return {
    recordId: row.recordId,
    day: row.awardDay,
    title: row.title,
    cpvCode: row.cpvCode,
    amountLei: lei(row.amountLei),
    valueKind: row.valueKind,
    buyer: buyerOf(row),
    partners: row.winnerCount > 1 ? partnersOf(cui, row) : [],
    winnerCount: row.winnerCount,
  }
}

/** Whether a count's window lies wholly before the floor: the API raised its start past its end. */
function beforeFloorOf(window: RawSupplierAwardCounts['window']): boolean {
  return window.to !== null && window.to < window.floor
}

export interface SupplierAwardsInput {
  readonly cui: string
  readonly summary: RawSupplierAwardCounts
  /** The year each counted alias stands for, with its counts; null where the year was not asked (no cutoff for the year in progress). */
  readonly years: readonly { readonly year: number; readonly counts: RawSupplierAwardCounts | null }[]
  readonly rows: readonly RawSupplierAwardRow[]
  /** The list's total and depth, from its first page. */
  readonly total: number
  readonly depthLimited: boolean
  /** The asked start of the period (`YYYY-MM-DD`). */
  readonly askedFrom: string
  /** A later page not read: held back for a reader not signed in, or refused. */
  readonly pastFirstPage?: 'held' | 'refused'
}

export function mapSupplierAwards(input: SupplierAwardsInput): SupplierAwards {
  const { cui, summary, rows } = input
  const records = rows.map((row) => supplierAwardRecordOf(cui, row))
  const complete = !input.depthLimited && rows.length >= input.total

  // Partners: once per award they shared with the firm; a winner served with no code or foreign name is not told apart from another.
  const partnerMap = new Map<string, { label: string; link: SupplierAwardParty['link']; contracts: number; buyers: Set<string> }>()
  for (const record of records) {
    for (const partner of record.partners) {
      const key = partner.key ?? partner.code
      if (key === null || key === undefined) continue
      const entry = partnerMap.get(key) ?? { label: partner.label, link: partner.link, contracts: 0, buyers: new Set<string>() }
      entry.contracts += 1
      if (record.buyer) entry.buyers.add(record.buyer.label)
      partnerMap.set(key, entry)
    }
  }

  const byBuyer = new Map<string, { label: string; authority: boolean; count: number }>()
  const counties = new Map<string, number>()
  for (const row of rows) {
    if (!row.buyer) continue
    const shown = caBuyerShown(row.buyer)
    const entry = byBuyer.get(row.buyer.fiscalCode) ?? { label: caPartyLabel(shown, 'buyer'), authority: shown.authority, count: 0 }
    entry.count += 1
    byBuyer.set(row.buyer.fiscalCode, entry)
    if (row.buyer.countyCode) counties.set(row.buyer.countyCode, (counties.get(row.buyer.countyCode) ?? 0) + 1)
  }
  const scanned = rows.length

  const coded = rows.filter((row) => row.cpvCode)
  const uncoded = scanned - coded.length
  // By count: the money is the build's, never added up from the records here.
  const categories = [
    ...readerCategories(
      coded.map((row) => ({ prefix: row.cpvCode ?? '', value: null, count: 1 })),
      uncoded > 0 ? { prefix: '', value: null, count: uncoded } : null,
    ),
  ].sort((a, b) => b.count - a.count)

  // A year the floor cuts (its count starts after 1 January) is counted only in part: a zero there is not a year with none.
  const partOfYear = (year: number, window: RawSupplierAwardCounts['window']) => window.from > `${year}-01-01`
  const years = input.years.map(({ year, counts }): YearPoint => ({
    year,
    value: null,
    count: counts && !beforeFloorOf(counts.window) && !(partOfYear(year, counts.window) && counts.recordCount === 0) ? counts.recordCount : null,
  }))

  return {
    window: summary.window,
    beforeFloor: beforeFloorOf(summary.window),
    clipped: input.askedFrom < summary.window.floor && !beforeFloorOf(summary.window),
    depthLimited: input.depthLimited,
    dataAsOf: summary.dataAsOf,
    ...(input.pastFirstPage ? { pastFirstPage: input.pastFirstPage } : {}),
    years,
    picture: {
      count: summary.recordCount,
      valued: summary.valuedCount,
      identityReview: summary.identityReviewCount,
      undated: summary.undatedCount,
      scanned,
      complete,
      together: records.filter((record) => record.winnerCount > 1).length,
      partners: [...partnerMap.entries()]
        .map(([key, entry]): AwardPartner => ({ key, label: entry.label, link: entry.link, contracts: entry.contracts, buyers: [...entry.buyers] }))
        .sort((a, b) => b.contracts - a.contracts || a.label.localeCompare(b.label, 'ro')),
      clients: [...byBuyer.entries()]
        .map(([code, entry]): AwardClientRow => ({ code, label: entry.label, authority: entry.authority, count: entry.count, share: scanned > 0 ? entry.count / scanned : 0 }))
        .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'ro')),
      buyers: byBuyer.size,
      largest: records.filter((record) => record.amountLei !== null).slice(0, SUPPLIER_LARGEST_AWARDS),
      categories,
      counties: [...counties.entries()]
        .map(([code, count]): CountyFigureRow => ({ code, count, value: null, share: scanned > 0 ? count / scanned : null }))
        .sort((a, b) => b.count - a.count),
    },
  }
}

// ──────────────────────────────────────────────────────────── money ──

/**
 * A supplier's contract-award money (owner, 28 November 2026: „totals like
 * the buyer page"): the money build's figure per value kind, never summed;
 * or withheld, when the build gives the supplier no id (`withheld_d6`) —
 * never said as zero, and never as the awards being hidden: they are listed.
 */
export type SupplierAwardTotals =
  | { readonly kind: 'figures'; readonly figures: readonly CaTotalFigure[]; readonly explanation: CaServedText }
  | { readonly kind: 'withheld' }

export function mapSupplierAwardTotals(raw: RawSupplierAwardTotal): SupplierAwardTotals {
  if (raw.notes.some((note) => note.key === 'withheld_d6')) return { kind: 'withheld' }
  const figures: CaTotalFigure[] = []
  for (const valueKind of CA_TOTAL_KINDS) {
    const figure = raw.totals.find((entry) => entry.valueKind === valueKind)
    const sumLei = Number(figure?.sumLei)
    if (!figure || !Number.isFinite(sumLei)) continue
    const label = raw.included.valueKinds.find((entry) => entry.key === valueKind)
    figures.push({ valueKind, label: { ro: label?.labelRo ?? valueKind, en: label?.labelEn ?? valueKind }, sumLei, recordCount: Number(figure.recordCount) || 0 })
  }
  return { kind: 'figures', figures, explanation: { ro: raw.explanation.textRo, en: raw.explanation.textEn } }
}
