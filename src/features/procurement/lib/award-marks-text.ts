import { t } from '@lingui/core/macro'
import type { AwardMarks } from './award-marks'
import { leiExact } from './direct-purchase-text'
import { contractsCount, countText, moneyText } from './home-format'
import type { ProfileSide } from './notice-groups'

/** A contract's amount beside the drawing: exact under the scale's first line („sub 100"), short above it. */
export const markMoneyText = (amount: number): string => (amount < 100 ? leiExact(amount) : moneyText(amount))

/** What the home page's drawing of contracts holds, counted as drawn: a contract with no amount in lei has no place in it. */
export function marksCaption(marks: AwardMarks, drawn: number, words: string): string {
  const count = contractsCount(drawn)
  if (marks.rows.length < marks.total) return t`Cele mai mari din ${words}, după dată și valoare: ${count} din ${countText(marks.total)}`
  if (drawn === marks.total) return t`Contractele din ${words}, după dată și valoare`
  return t`${count} din ${words} cu valoare în lei, după dată și valoare`
}

/**
 * The same on a profile's page, where the caption also says which contracts the drawing leaves out. A firm's joint win is
 * never drawn: SEAP publishes the whole contract's amount, not the firm's part. An institution's is.
 */
export function profileMarksCaption(marks: AwardMarks, drawn: number, side: ProfileSide, words: string): string {
  if (drawn === marks.total) return t`Contractele din ${words}, după dată și valoare`
  const all = contractsCount(marks.total)
  // Every one read is drawn, and the period holds more: the largest.
  if (drawn === marks.rows.length) {
    return side === 'firm' ? t`Cele mai mari ${drawn} din cele ${all} din ${words}, fără cele câștigate în asociere` : t`Cele mai mari ${drawn} din cele ${all} din ${words}`
  }
  return side === 'firm'
    ? t`${drawn} din cele ${all} din ${words}, fără cele în verificare, în asociere sau fără valoare`
    : t`${drawn} din cele ${all} din ${words}, fără cele în verificare sau fără valoare`
}
