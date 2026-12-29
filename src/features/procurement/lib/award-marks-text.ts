import { t } from '@lingui/core/macro'
import type { AwardMarks } from './award-marks'
import { contractsCount, countText } from './home-format'
import type { ProfileSide } from './notice-groups'

/** What a drawing of contracts holds, counted as drawn: a contract with no amount in lei has no place in it, nor a firm's joint win. */
export function marksCaption(marks: AwardMarks, drawn: number, side: ProfileSide, words: string): string {
  const count = contractsCount(drawn)
  if (marks.rows.length < marks.total) return t`Cele mai mari din ${words}, după dată și valoare: ${count} din ${countText(marks.total)}`
  if (drawn === marks.total) return t`Contractele din ${words}, după dată și valoare`
  return side === 'firm' ? t`${count} din ${words} câștigate singură, după dată și valoare` : t`${count} din ${words} cu valoare în lei, după dată și valoare`
}
