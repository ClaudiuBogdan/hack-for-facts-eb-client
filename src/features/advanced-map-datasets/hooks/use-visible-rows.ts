import { useMemo } from 'react'
import type { AdvancedMapDatasetDraftRow } from '../types'

/** The values bar's filters: a search over names and SIRUTA codes, a county, and „Doar completate”. */
export interface GridFilters {
  readonly query: string
  readonly county: string
  readonly filledOnly: boolean
}

function fold(text: string): string {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
}

/**
 * The rows the filters keep. `filledKeys` is the set of rows that had a value when the page opened (or when the caller
 * last froze it: the filter turned on, an import, undo/redo, a version restored): with „Doar completate” on, only those;
 * off, those first, then the rest. Each part keeps the order of `rows`, which the draft holds in name order. The set is
 * frozen, so clearing or typing a value does not move a row from under the cursor.
 */
export function useVisibleRows({
  rows,
  filters,
  filledKeys,
}: {
  readonly rows: readonly AdvancedMapDatasetDraftRow[]
  readonly filters: GridFilters
  readonly filledKeys: ReadonlySet<string>
}): readonly AdvancedMapDatasetDraftRow[] {
  const { query, county, filledOnly } = filters
  return useMemo(() => {
    const folded = fold(query.trim())
    const matching = rows.filter(
      (row) => (county === '' || row.countyName === county) && (folded === '' || fold(row.name).includes(folded) || row.sirutaCode.startsWith(folded)),
    )
    const filled = matching.filter((row) => filledKeys.has(row.sirutaCode))
    return filledOnly ? filled : [...filled, ...matching.filter((row) => !filledKeys.has(row.sirutaCode))]
  }, [rows, query, county, filledOnly, filledKeys])
}
