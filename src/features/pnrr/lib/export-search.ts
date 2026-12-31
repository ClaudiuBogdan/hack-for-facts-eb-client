import type { PnrrSearchState } from '@/schemas/pnrr'
import { ANOMALY_CONFIG, DATA_QUALITY_SIGNAL_CONFIG } from './anomaly-definitions'

/**
 * The search an export asks for. The signals tab shows only projects with a
 * signal although no filter says so: its export names every signal instead.
 */
export function getPnrrExportSearch(search: Partial<PnrrSearchState>): Partial<PnrrSearchState> {
  const namesSignals =
    search.onlyAnomalies || search.anomalyTypes?.length || search.dataQualitySignalTypes?.length
  if (search.view !== 'anomalies' || namesSignals) return search

  return {
    ...search,
    anomalyTypes: ANOMALY_CONFIG.map(({ type }) => type),
    dataQualitySignalTypes: DATA_QUALITY_SIGNAL_CONFIG.map(({ type }) => type),
  }
}
