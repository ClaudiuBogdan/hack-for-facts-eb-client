import type { Period } from './analytics-model'
import { DIRECT_COMPARABLE_FROM } from './direct-years'

/** The analytics period menu's steps and the periods its cells stand for (`analytics-period-menu.tsx`). */

export type PeriodStep = 'an' | 'trimestru' | 'luna'

/** The first year the menu offers: the direct purchases' comparable years (the page's „din 2018" question). */
export const MENU_FIRST_YEAR = DIRECT_COMPARABLE_FROM

export const pad = (month: number) => String(month).padStart(2, '0')

/** The months a quarter of a year runs, `YYYY-MM` from–to. */
export function quarterMonths(year: number, quarter: number): { readonly from: string; readonly to: string } {
  return { from: `${year}-${pad(quarter * 3 - 2)}`, to: `${year}-${pad(quarter * 3)}` }
}

/** A month's period: from 1 January of its year through it, or the month alone. */
export function monthPeriod(month: string, fromJanuary: boolean): Period {
  return { kind: 'months', from: fromJanuary ? `${month.slice(0, 4)}-01` : month, to: month }
}

/**
 * Where the menu opens for the period asked: its step, its year (none for the last twelve months: the data's last year,
 * once read), and whether a month counts from 1 January. A quarter's
 * three months open on the quarter (January to March too, which is also March from 1 January); a run of months that is
 * neither opens on its last month's year, with nothing marked.
 */
export function stepOf(period: Period): { readonly step: PeriodStep; readonly year: number | null; readonly fromJanuary: boolean } {
  if (period.kind === 'recent') return { step: 'an', year: null, fromJanuary: true }
  if (period.kind === 'year') return { step: 'an', year: period.year, fromJanuary: true }
  const year = Number(period.to.slice(0, 4))
  const sameYear = period.from.slice(0, 4) === period.to.slice(0, 4)
  const fromMonth = Number(period.from.slice(5))
  const toMonth = Number(period.to.slice(5))
  if (sameYear && toMonth - fromMonth === 2 && fromMonth % 3 === 1) return { step: 'trimestru', year, fromJanuary: true }
  if (period.from === period.to) return { step: 'luna', year, fromJanuary: false }
  return { step: 'luna', year, fromJanuary: true }
}

/** Whether two periods are the same choice. */
export const samePeriod = (a: Period, b: Period): boolean =>
  a.kind === b.kind && (a.kind !== 'year' || (b.kind === 'year' && a.year === b.year)) && (a.kind !== 'months' || (b.kind === 'months' && a.from === b.from && a.to === b.to))

/**
 * The first year a population's menu offers: `MENU_FIRST_YEAR`, or the contract awards' floor year when the API serves
 * an earlier one (owner, 1 December 2026: the contracts and frameworks tabs start at min(the direct purchases' year, the floor's year); a floor
 * inside a year still offers that year, cut at the floor). The direct purchases pass no floor and keep their own.
 */
export function menuStartYear(contractFloor: string | null | undefined): number {
  const year = contractFloor && /^\d{4}-\d{2}-\d{2}$/u.test(contractFloor) ? Number(contractFloor.slice(0, 4)) : MENU_FIRST_YEAR
  return Math.min(MENU_FIRST_YEAR, year)
}

/** The years the menu offers, newest first: from its first year (`menuStartYear`) through the data's year, and the year asked whatever it is. */
export function menuYears(lastYear: number, asked: Period, start: number = MENU_FIRST_YEAR): readonly number[] {
  const years = Array.from({ length: Math.max(lastYear - start + 1, 1) }, (_, index) => lastYear - index)
  if (asked.kind === 'year' && !years.includes(asked.year)) return [...years, asked.year].sort((a, b) => b - a)
  return years
}

/** The first year the menu steps back to: its first year (`menuStartYear`), or an earlier year the period asked names. */
export function firstMenuYear(asked: Period, start: number = MENU_FIRST_YEAR): number {
  const year = asked.kind === 'year' ? asked.year : asked.kind === 'months' ? Number(asked.from.slice(0, 4)) : start
  return Math.min(start, year)
}
