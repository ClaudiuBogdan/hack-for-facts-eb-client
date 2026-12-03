import { describe, expect, it } from 'vitest'

import { duplicateChartSeries } from './useChartStore'

import type { Series } from '@/schemas/charts'

describe('chart series duplication (BUD-1WE7)', () => {
  it('keeps the exclude-transfers option for both series kinds', () => {
    for (const series of [
      { id: 'a', type: 'line-items-aggregated-yearly', label: 'A', filter: { account_category: 'ch', exclude_transfers: true } },
      { id: 'b', type: 'commitments-analytics', label: 'B', filter: { report_type: 'DETAILED', exclude_transfers: true } },
    ]) {
      const copy = duplicateChartSeries(series as unknown as Series)
      expect(copy.id).not.toBe(series.id)
      expect((copy as unknown as { filter: Record<string, unknown> }).filter.exclude_transfers).toBe(true)
    }
  })
})
