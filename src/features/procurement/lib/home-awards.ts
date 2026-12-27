import type { RecordRow, Records } from '../api/procurement-analytics-api'
import type { RawCaBuyer, RawCaWinner } from '../api/graphql/procurement-contract-award-queries'
import { caBuyerShown, caWinnerShown, type CaPartyShown } from './contract-award-model'
import { tidyTitle } from './home-model'

/**
 * The front door's contract awards (`/procurement`, „Cele mai mari contracte"
 * and „Cele mai noi"): the analytics page's own records read (the national
 * contract-award list, by value), one row per award.
 *
 * A records row names a supplier only for an award with one winner the API
 * shows; for a joint award, and for a single winner it withholds, it names
 * none. Which of the two is said by the award's own read (the contract-award
 * page's): its winners, each said as that page says them, and how many there
 * are. Without that read the row names no winner and says no association.
 *
 * Every name is said as the API serves it, under the award page's rules
 * (`caWinnerShown`, `caBuyerShown`, `caPartyLabel`): never re-cased, a masked
 * name never touched.
 */

/** How many of the year's largest contract awards „Firmele care vând statului" lists. */
export const HOME_LARGEST_AWARDS = 8

export interface HomeAward {
  /** The award's id: its page is `/procurement/contract-awards/$id` when `linked`. */
  readonly id: string
  /** The API has the award's published record (`detailsAvailable`): its page opens. */
  readonly linked: boolean
  /** Counted by the figures, its published record not in this release: no title, buyer or winner to say. */
  readonly detailsPending: boolean
  readonly date: string | null
  readonly title: string | null
  readonly buyer: CaPartyShown | null
  /** The winners as the API serves them; null when neither the list nor the award's own read names them. */
  readonly winners: readonly CaPartyShown[] | null
  /** Won by an association of firms (the award's own read counts more than one winner). */
  readonly joint: boolean
  /**
   * The award's published value, in lei: the whole contract's, never a member's part. Null when the API gives none —
   * as when it withholds the money and lists the newest instead of the largest.
   */
  readonly value: number | null
}

export interface HomeAwards {
  readonly rows: readonly HomeAward[]
  /** The API withheld the value order: the rows are the newest, not the largest. */
  readonly newestFirst: boolean
  /** The figures abstain for this scope (the API's `answerability`): there is no list to show, which is not „none". */
  readonly unavailable: boolean
}

/** One award's parties, from its own read. */
export interface AwardParties {
  readonly winnerCount: number
  readonly winners: readonly Pick<RawCaWinner, 'displayKind' | 'fiscalCode' | 'name' | 'country'>[]
  readonly buyer: Pick<RawCaBuyer, 'displayKind' | 'fiscalCode' | 'name'> | null
}

const clean = (value: string | null | undefined): string | null => value?.trim() || null

/** A party's name on a records row: none when the API's display name only repeats its code (it has no name for it). */
function listedName(party: { readonly cui: string | null; readonly name: string | null }): string | null {
  const name = clean(party.name)
  return name && name !== clean(party.cui) ? name : null
}

/**
 * The list's own supplier, as the API serves it (its `displayKind`): a company by its name, a masked name as masked, a
 * code alone; null when the list names none (a joint award, or a single winner it withholds).
 */
function listedWinner(row: RecordRow): CaPartyShown | null {
  const code = clean(row.supplier.cui)
  const kind = row.supplier.displayKind
  if (!kind || (code === null && listedName(row.supplier) === null)) return null
  return caWinnerShown({ displayKind: kind, fiscalCode: code, name: listedName(row.supplier) })
}

/** The list's own buyer: by its name, else by its code, as the award's page says a buyer it has no name for. */
function listedBuyer(row: RecordRow): CaPartyShown | null {
  const name = listedName(row.authority)
  const code = clean(row.authority.cui)
  if (name) return { kind: 'company', name, code }
  return code ? { kind: 'company', name: null, code } : null
}

/** The row's buyer: as the list names it, else as the award's own read does (which can have SEAP's name for a code), else its code. */
function buyerOf(row: RecordRow, own: AwardParties | undefined): CaPartyShown | null {
  if (listedName(row.authority) === null && own?.buyer) return caBuyerShown(own.buyer)
  return listedBuyer(row)
}

/** The rows whose winners the list does not name, and whose own record the API has: the award's own read says them. */
export function awardsToRead(records: Pick<Records, 'rows'>): readonly string[] {
  return records.rows.flatMap((row) => (row.href !== null && !row.detailsPending && listedWinner(row) === null ? [row.id] : []))
}

/** The rows, each with its parties: from the list, or from the award's own read where the list names none. */
export function homeAwardsOf(records: Pick<Records, 'rows' | 'valueOrderWithheld' | 'abstained'>, parties: ReadonlyMap<string, AwardParties>): HomeAwards {
  const rows = records.rows.map((row): HomeAward => {
    const pending = row.detailsPending === true
    const listed = pending ? null : listedWinner(row)
    const own = pending || listed ? undefined : parties.get(row.id)
    const winners = listed ? [listed] : own && own.winners.length > 0 ? own.winners.map((winner) => caWinnerShown(winner)) : null
    return {
      id: row.id,
      linked: row.href !== null,
      detailsPending: pending,
      date: row.date,
      title: pending ? null : tidyTitle(row.title),
      buyer: pending ? null : buyerOf(row, own),
      winners,
      joint: own !== undefined && own.winnerCount > 1,
      value: row.value !== null && Number.isFinite(row.value) ? row.value : null,
    }
  })
  return { rows, newestFirst: records.valueOrderWithheld === true, unavailable: records.abstained === true }
}
