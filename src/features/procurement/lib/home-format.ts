import { plural, t } from '@lingui/core/macro'
import { formatHubMonth, formatHubNumber, formatHubValue, hubNumberLocale, hubUnitWord } from '@/features/private-companies/lib/hub-format'
import type { HomeGrain } from './home-model'

/**
 * Numbers on the front door follow the page's language, as the `/ins` and
 * `/companies` hubs' do: separators from the locale, money on one scale per
 * magnitude and never past billions, a figure and its unit joined by a
 * no-break space.
 */

const NBSP = '\u00a0'

/**
 * A label set mid-sentence: its first letter lowered, unless the first word is
 * an acronym („IT și telecomunicații" stays; „Drumuri" becomes „drumuri").
 */
export function lowerFirst(text: string): string {
  const second = text.charAt(1)
  if (second && second === second.toLocaleUpperCase('ro-RO') && second !== second.toLocaleLowerCase('ro-RO')) return text
  return text.charAt(0).toLocaleLowerCase('ro-RO') + text.slice(1)
}

/** „18,0 mld. lei", „93,9 mil. lei", „8.948 lei", „0,01 lei". */
export function moneyText(value: number): string {
  return `${moneyFigure(value)}${NBSP}${hubUnitWord('lei')}`
}

/** The figure alone, for a label on a chart whose unit is said once: „18,0 mld.". Under one leu the bani are the amount, never „0". */
export function moneyFigure(value: number): string {
  return value > 0 && value < 1 ? formatHubNumber(value, { digits: 2 }) : formatHubValue(value, 'lei').value
}

export function countText(value: number): string {
  return formatHubNumber(value)
}

/**
 * A share as a percentage and its decimals. A part never rounds up to the whole: 99,6 where 100 would stand, and 99,9 at
 * most. „All" is never decided from a share (a floating-point 0,9999999995 is not all): the callers compare counts.
 */
export function percentFigure(fraction: number, digits = 1): { readonly value: number; readonly digits: number } {
  const scale = 10 ** digits
  const value = Math.round(fraction * 100 * scale) / scale
  return fraction < 1 && value >= 100 ? { value: Math.min(Math.floor(fraction * 1000) / 10, 99.9), digits: 1 } : { value, digits }
}

/** One decimal by default: „36,7%". */
export function percentText(fraction: number, digits = 1): string {
  const figure = percentFigure(fraction, digits)
  return `${formatHubNumber(figure.value, { digits: figure.digits })}%`
}

/** A share in a ranking: a decimal under a tenth, none from there up: „8,1%", „12%". */
export function rankShareText(fraction: number): string {
  return percentText(fraction, fraction < 0.1 ? 1 : 0)
}

/** A count past a million as „2,01 mil.", the whole figure below it. */
export function bigCountText(value: number): string {
  return value >= 1_000_000 ? `${formatHubNumber(value / 1_000_000, { digits: 2 })}${NBSP}${t`mil.`}` : formatHubNumber(value)
}

/** `2026-05` → „mai 2026", in the page's language. */
export function monthText(month: string): string {
  return formatHubMonth(month)
}

const shortMonthFormatters = new Map<string, Intl.DateTimeFormat>()

/** `2025-06` → „iun. 2025", in the page's language: a month where the room is a button's; an unreadable month as written. */
export function shortMonthText(month: string): string {
  const match = /^(\d{4})-(\d{2})$/u.exec(month)
  if (!match) return month
  const locale = hubNumberLocale()
  let formatter = shortMonthFormatters.get(locale)
  if (!formatter) {
    formatter = new Intl.DateTimeFormat(locale, { month: 'short', year: 'numeric', timeZone: 'UTC' })
    shortMonthFormatters.set(locale, formatter)
  }
  return formatter.format(new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, 1)))
}

const dayFormatters = new Map<string, Intl.DateTimeFormat>()

/** `2026-11-28` → „28 nov.", in the page's language; with the month in full where a sentence may end after it. An unreadable date as written. */
export function dayText(date: string, month: 'short' | 'long' = 'short'): string {
  const locale = hubNumberLocale()
  const key = `${locale} ${month}`
  let formatter = dayFormatters.get(key)
  if (!formatter) {
    formatter = new Intl.DateTimeFormat(locale, { day: 'numeric', month, timeZone: 'UTC' })
    dayFormatters.set(key, formatter)
  }
  const parsed = new Date(`${date.slice(0, 10)}T00:00:00Z`)
  return Number.isNaN(parsed.getTime()) ? date : formatter.format(parsed)
}

// ─────────────────────────────────────────── counts with their nouns ──
// Romanian writes „de" before a count ending in 20–99 or 00 and not before
// one ending in 01–19; the plural categories carry exactly that rule.

export function contractsCount(value: number): string {
  return plural(value, { one: '# contract', few: '# contracte', other: '# de contracte' })
}

export function directPurchasesCount(value: number): string {
  return plural(value, { one: '# achiziție directă', few: '# achiziții directe', other: '# de achiziții directe' })
}

export function purchasesCount(value: number): string {
  return plural(value, { one: '# achiziție', few: '# achiziții', other: '# de achiziții' })
}

export function firmsCount(value: number): string {
  return plural(value, { one: '# firmă', few: '# firme', other: '# de firme' })
}

/** Suppliers as the API counts them: firms, and the natural persons' group as one. */
export function suppliersCount(value: number): string {
  return plural(value, { one: '# furnizor', few: '# furnizori', other: '# de furnizori' })
}

export function institutionsCount(value: number): string {
  return plural(value, { one: '# instituție', few: '# instituții', other: '# de instituții' })
}

/** Past a million the figure is shortened („2,01 mil. de achiziții directe"), and a million always takes „de". */
export function directPurchasesBig(value: number): string {
  if (value < 1_000_000) return directPurchasesCount(value)
  const figure = bigCountText(value)
  return t`${figure} de achiziții directe`
}

/** Beside a number of direct purchases that holds January to March 2018 (`holdsOldPortal`; owner, 25 December 2026). */
export function oldPortalText(): string {
  return t`Numărul achizițiilor din ianuarie–martie 2018 nu se compară cu alte perioade: portalul vechi SEAP înregistra fiecare produs ca achiziție separată.`
}

/** A population's records, counted: contracts or direct purchases. */
export function unitCount(grain: HomeGrain, value: number): string {
  return grain === 'contract' ? contractsCount(value) : directPurchasesCount(value)
}
