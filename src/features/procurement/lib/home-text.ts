import type { I18n } from '@lingui/core'
import { plural, t } from '@lingui/core/macro'
import type { CategoryFigure, ReaderCategory } from './home-categories'
import { OTHER_CATEGORY, UNKNOWN_CATEGORY } from './home-categories'
import { bigCountText, lowerFirst, moneyText, percentText } from './home-format'

/**
 * The front door's sentences. Each is computed from the read and returns
 * null when the data would contradict it or say nothing worth a line — the
 * band then shows no lede, rather than a sentence that holds only for the
 * year it was written.
 */

function isNamed(category: ReaderCategory): boolean {
  return category.key !== OTHER_CATEGORY.key && category.key !== UNKNOWN_CATEGORY.key
}

/** Categories with known money, and the most any bucket outside the named ones holds. */
function split(rows: readonly CategoryFigure[]): { readonly named: readonly CategoryFigure[]; readonly restMax: number } {
  const valued = rows.filter((row) => row.value !== null && row.value > 0 && row.share !== null)
  return {
    named: valued.filter((row) => isNamed(row.category)),
    restMax: Math.max(0, ...valued.filter((row) => !isNamed(row.category)).map((row) => row.value ?? 0)),
  }
}

/**
 * „La drumuri, poduri și autostrăzi a mers 37% din valoarea contractelor
 * atribuite în 2025, 38,0 mld. lei. Urmează …" — while the largest named
 * category holds a fifth of the money or more. „Urmează" and „cei mai mulți
 * bani" are said only of a category no other bucket outweighs, „Altele" and
 * the uncoded included.
 */
export function whatLede(
  categories: { readonly contract: readonly CategoryFigure[]; readonly direct: readonly CategoryFigure[] },
  year: number,
  i18n: I18n,
): string | null {
  const contract = split(categories.contract)
  const [first, second] = contract.named
  if (!first || first.value === null || first.share === null || first.share < 0.2) return null
  const label = lowerFirst(i18n._(first.category.label))
  const share = percentText(first.share, 0)
  const value = moneyText(first.value)
  const lead = t`La ${label} a mers ${share} din valoarea contractelor atribuite în ${year}, ${value}.`
  const next =
    second && second.share !== null && (second.value ?? 0) >= contract.restMax
      ? t`Urmează ${lowerFirst(i18n._(second.category.label))}, cu ${percentText(second.share, 0)}.`
      : ''
  const direct = split(categories.direct)
  const top = direct.named[0]
  const directLine =
    top && top.share !== null && (top.value ?? 0) >= direct.restMax
      ? t`La achizițiile directe, cei mai mulți bani merg pe ${lowerFirst(i18n._(top.category.label))} (${percentText(top.share, 0)}).`
      : ''
  return [lead, next, directLine].filter(Boolean).join(' ')
}

/** The county that buys most per resident and the one that buys least, against the country. */
export function countyLede(
  values: readonly { readonly code: string; readonly value: number }[],
  national: number | null,
  name: (code: string) => string,
): string | null {
  if (national === null || values.length < 2) return null
  const sorted = [...values].sort((a, b) => b.value - a.value)
  const top = sorted[0]
  const bottom = sorted[sorted.length - 1]
  if (!top || !bottom) return null
  const topName = name(top.code)
  const bottomName = name(bottom.code)
  const topValue = moneyText(Math.round(top.value))
  const bottomValue = moneyText(Math.round(bottom.value))
  const nationalValue = moneyText(Math.round(national))
  return t`${topName} cumpără direct de ${topValue} pe locuitor, ${bottomName} de ${bottomValue}. Media țării: ${nationalValue}.`
}

// ─────────────────────────────────────────────────────── figure notes ──

/** „2,01 mil. de cumpărături, fără TVA": a million always takes „de", a count below it by Romanian's plural rule. */
export function directPurchasesNote(count: number): string {
  if (count >= 1_000_000) {
    const figure = bigCountText(count)
    return t`${figure} de cumpărături, fără TVA`
  }
  return plural(count, { one: 'O cumpărătură, fără TVA', few: '# cumpărături, fără TVA', other: '# de cumpărături, fără TVA' })
}

/** „Și 88.105 acorduri-cadru". */
export function frameworksNote(count: number): string {
  return plural(count, { one: 'Și un acord-cadru', few: 'Și # acorduri-cadru', other: 'Și # de acorduri-cadru' })
}
