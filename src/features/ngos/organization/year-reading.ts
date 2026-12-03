import { t } from '@lingui/core/macro'
import { formatNgoMoneyText } from '@/features/ngos/hub/ngo-format'
import { needsReview, resultOf, type YearPoint } from './model'

/** A year of the NGO's money in words: the chart's reading, for its tooltip and its accessible value. */

export const money = (value: number | null) => (value === null ? '—' : formatNgoMoneyText(value))

/** A year's result by its sign: a surplus, a deficit, or neither. */
export function resultLabel(value: number | null): string {
  if (value === null || value === 0) return t`Rezultat`
  return value > 0 ? t`Excedent` : t`Deficit`
}

/** A year in words: its three figures, or that the platform has no statement for it. */
export function yearReading(point: YearPoint): string {
  const year = point.year
  if (!point.statement) return t`${year}: nicio situație pe platformă`
  const result = resultOf(point.statement)
  const revenue = money(point.revenue)
  const expenses = money(point.expenses)
  // Lower case inside the sentence: „…, excedent 1,7 mil. lei".
  const label = result === null || result === 0 ? t`rezultat` : result > 0 ? t`excedent` : t`deficit`
  const outcome = money(result === null ? null : Math.abs(result))
  const text = t`${year}: venituri ${revenue}, cheltuieli ${expenses}, ${label} ${outcome}`
  // The figures as published, and that the server asks them verified.
  return needsReview(point.statement) ? `${text}, ${t`de verificat`}` : text
}
