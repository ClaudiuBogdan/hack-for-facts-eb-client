import type { CaPartyShown } from './contract-award-model'
import { tidyName, tidyTitle } from './home-model'
import { shiftMonth } from './profile-period'

/**
 * Contract awards as points: twelve months along, the value's power of ten
 * up. What a chart can place, where, and the same points as a ranking.
 */

/** A record of the analysis (`procurementRecords`), which names no winner here. */
export interface AwardMark {
  readonly id: string
  readonly day: string | null
  /** In lei; null when the analysis counts none for it. */
  readonly amount: number | null
  readonly title: string | null
  /** Its published record is not in the API's release now: shown, its page not linked. */
  readonly unlinked?: true
}

/** The largest records of a scope, up to a page of them, and how many the scope holds. */
export interface AwardMarks {
  readonly total: number
  readonly rows: readonly AwardMark[]
}

export type DrawnMark = AwardMark & { readonly day: string; readonly amount: number }

/** The ones a chart can place: with a day and an amount in lei. */
export const drawableMarks = (marks: readonly AwardMark[]): readonly DrawnMark[] =>
  marks.filter((mark): mark is DrawnMark => mark.day !== null && mark.amount !== null && mark.amount > 0)

export interface PlacedMark {
  readonly place: number
  readonly mark: DrawnMark
  /** Places are left out before this one. */
  readonly gap: boolean
}

/** Largest first. */
export const placedMarks = (marks: readonly AwardMark[]): readonly PlacedMark[] =>
  [...drawableMarks(marks)].sort((a, b) => b.amount - a.amount).map((mark, index) => ({ place: index + 1, mark, gap: false }))

/** The first `size`, then the page's own record with its place when it is not one of them. */
export function shortRanking(marks: readonly AwardMark[], currentId: string | null, size: number): readonly PlacedMark[] {
  const placed = placedMarks(marks)
  const own = placed.find(({ mark }) => mark.id === currentId)
  const top = placed.slice(0, size)
  return own && own.place > size ? [...top, { ...own, gap: own.place > size + 1 }] : top
}

/** The powers of ten a set of values spans, at least two steps of them. */
export function powersOf(values: readonly number[]): { readonly from: number; readonly to: number } {
  const logs = values.filter((value) => value > 0).map(Math.log10)
  if (logs.length === 0) return { from: 3, to: 5 }
  const from = Math.floor(Math.min(...logs))
  return { from, to: Math.max(from + 2, Math.ceil(Math.max(...logs))) }
}

const startOf = (month: string) => Date.parse(`${month}-01T00:00:00Z`)

/** A day's place in the twelve months from `month` (`2025-01`), 0 to 1. */
export function placeInSpan(day: string, month: string): number {
  const start = startOf(month)
  const at = Date.parse(`${day.slice(0, 10)}T00:00:00Z`)
  return Math.min(1, Math.max(0, (at - start) / (startOf(shiftMonth(month, 12)) - start)))
}

export const spanMonths = (month: string): readonly string[] => Array.from({ length: 12 }, (_, index) => shiftMonth(month, index))

export const markTitle = (mark: Pick<AwardMark, 'title'>): string | null => tidyTitle(mark.title)

/** A company's name as a reader writes it; anyone else as served. */
export const readerShown = <T extends CaPartyShown>(shown: T): T => (shown.kind === 'company' && shown.name ? { ...shown, name: tidyName(shown.name) } : shown)
