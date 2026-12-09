import { isDecimalString } from '@/lib/exact-decimal'

/**
 * A spreadsheet opening a CSV reads a cell that starts with `=`, `+`, `-` or
 * `@` (or a tab or a carriage return) as a formula, and may run it. Source
 * text written into an export (a name, a title) is guarded with a leading
 * `'`, so the reader sees the text and nothing runs.
 *
 * A plain decimal (`-1234.56`) is a number to the spreadsheet, never a
 * formula, and is written as it is: the API sends amounts as decimal strings,
 * and a negative amount stays a number in the file.
 */
const FORMULA_START = /^[=+\-@\t\r]/u

export function neutralizeSpreadsheetFormula(text: string): string {
  return FORMULA_START.test(text) && !isDecimalString(text) ? `'${text}` : text
}
