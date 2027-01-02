import { PNRR_COMPARISON_VALUES, type PnrrSearchState } from '@/schemas/pnrr'

/**
 * The search an export asks for. The tab of the comparisons shows only
 * projects that match one, although no filter says so: its export names them
 * all instead.
 */
export function getPnrrExportSearch(search: Partial<PnrrSearchState>): Partial<PnrrSearchState> {
  if (search.view !== 'anomalies' || search.comparisons?.length) return search
  return { ...search, comparisons: [...PNRR_COMPARISON_VALUES] }
}
