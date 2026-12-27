import { rows } from './filing-2027.json'
import type { BudgetLine } from './proposal'

// Page numbers and filenames changed on 23 December. Always link the
// preliminary 2026 column to its own page in the 21 December filing.
type Filing = { readonly filed: number | null; readonly url: string }
const sources: Readonly<Record<string, Filing>> = rows

export function filingFor(line: BudgetLine) {
  return sources[line.kind === 'institution' ? line.code + '/' : '/' + line.code]
}

export function filingForPair(authority: string, purpose: string) {
  return sources[authority + '/' + purpose]
}
