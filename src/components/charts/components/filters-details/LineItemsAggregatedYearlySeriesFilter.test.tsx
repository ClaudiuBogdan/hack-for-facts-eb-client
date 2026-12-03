import { describe, expect, it, vi } from 'vitest'

import { render, screen } from '@/test/test-utils'

import { LineItemsAggregatedYearlySeriesFilter } from './LineItemsAggregatedYearlySeriesFilter'

import type { SeriesConfiguration } from '@/schemas/charts'

vi.mock('@/lib/chart-filter-utils', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/chart-filter-utils')>()),
  useFilterKeyLabel: () => (key: string) => key,
  useMapFilterValue: () => ({ mapValueToLabel: (_: string, value: unknown) => String(value) }),
  getSortOrder: () => 0,
  createEntityUrl: (cui: string) => `/entities/${cui}`,
}))
vi.mock('../../hooks/useChartStore', () => ({ useChartStore: () => ({ updateSeries: vi.fn() }) }))

const series = (filter: Record<string, unknown>) =>
  ({ id: 's', type: 'line-items-aggregated-yearly', filter }) as unknown as SeriesConfiguration

describe('execution filter summary (BUD-1WE7)', () => {
  it('shows the exclude-transfers option', () => {
    render(<LineItemsAggregatedYearlySeriesFilter series={series({ account_category: 'ch', exclude_transfers: true })} />)
    expect(screen.getByText('Exclude transfers')).toBeInTheDocument()
  })

  it('shows nothing about transfers by default', () => {
    render(<LineItemsAggregatedYearlySeriesFilter series={series({ account_category: 'ch' })} />)
    expect(screen.queryByText('Exclude transfers')).toBeNull()
  })
})
