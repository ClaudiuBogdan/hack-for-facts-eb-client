import { describe, expect, it, vi } from 'vitest'

import { render, screen } from '@/test/test-utils'

import { CommitmentsSeriesFilter } from './CommitmentsSeriesFilter'

import type { CommitmentsSeriesConfiguration } from '@/schemas/charts'

vi.mock('@/lib/chart-filter-utils', () => ({
  useFilterKeyLabel: () => (key: string) => key,
  useMapFilterValue: () => ({ mapValueToLabel: (_: string, value: unknown) => String(value) }),
  getSortOrder: () => 0,
  createEntityUrl: (cui: string) => `/entities/${cui}`,
}))

const series = (filter: Record<string, unknown>) =>
  ({ id: 's', type: 'commitments-analytics', metric: 'CREDITE_ANGAJAMENT', filter }) as unknown as CommitmentsSeriesConfiguration

describe('CommitmentsSeriesFilter summary (BUD-1WE7)', () => {
  it('shows an explicit transfer exclusion', () => {
    render(<CommitmentsSeriesFilter series={series({ report_type: 'DETAILED', exclude_transfers: true })} />)
    expect(screen.getByText('Exclude transfers')).toBeInTheDocument()
  })

  it('shows nothing about transfers by default', () => {
    render(<CommitmentsSeriesFilter series={series({ report_type: 'DETAILED' })} />)
    expect(screen.queryByText('Exclude transfers')).toBeNull()
  })
})
