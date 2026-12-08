import { t } from '@lingui/core/macro'
import { neutralizeSpreadsheetFormula } from '@/lib/spreadsheet-formula'

/**
 * The analysis page's ranked table as a file: the layer's own counts, the selection's total and the layer on every
 * row, the share left to the reader. The columns' names are fixed identifiers, the same in every language; the
 * first is the table's own caption.
 */

/** A cell, guarded against spreadsheet formulas (the site's shared guard) and quoted when it holds a separator. */
function cell(value: string | number): string {
  if (typeof value === 'number') return String(value)
  const safe = neutralizeSpreadsheetFormula(value)
  return /[",\n\r]/u.test(safe) ? `"${safe.replace(/"/gu, '""')}"` : safe
}

function csvOf(header: readonly string[], rows: readonly (readonly (string | number)[])[]): string {
  return [header.map(cell).join(','), ...rows.map((row) => row.map(cell).join(','))].join('\r\n')
}

/** The ranked rows; the rows the layer left out (`rest`) are one more row, so the file adds up to the selection. */
export function rankedCsv({
  rows,
  rest,
  total,
  layerId,
  rowName,
}: {
  readonly rows: readonly { readonly label: string; readonly n: number }[]
  readonly rest: number
  readonly total: number
  readonly layerId: string
  readonly rowName: string
}): string {
  const listed = rows.map((row) => [row.label, row.n, total, layerId] as const)
  const restRow = rest > 0 ? [[t`(restul, nelistat)`, rest, total, layerId] as const] : []
  return csvOf([rowName, 'acte', 'total_selectie', 'strat'], [...listed, ...restRow])
}
