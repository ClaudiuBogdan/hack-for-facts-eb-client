/**
 * After a change to the chart (moving a series, for one), the router can hand back the chart's filter objects
 * without a prototype. `String()` throws on such an object ("Cannot convert object to primitive value"), and the
 * filter displays used it to decide whether a value was set, which took the chart page to the error screen.
 */
import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@/test/test-utils'
import type { SeriesConfiguration } from '@/schemas/charts'
import { LineItemsAggregatedYearlySeriesFilter } from './LineItemsAggregatedYearlySeriesFilter'
import { CommitmentsSeriesFilter } from './CommitmentsSeriesFilter'

vi.mock('@lingui/react/macro', () => ({
  Trans: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}))
// The pills link with the router; only what they show matters here.
vi.mock('./FilterPill', () => ({ FilterPill: ({ value }: { value: React.ReactNode }) => <span>{value}</span> }))
vi.mock('../../hooks/useChartStore', () => ({ useChartStore: () => ({ updateSeries: vi.fn() }) }))
vi.mock('@/lib/chart-filter-utils', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/chart-filter-utils')>()),
  useMapFilterValue: () => ({ mapValueToLabel: (_key: string, value: unknown) => String(value) }),
}))

/** A copy of a plain object, nested objects included, with no prototype anywhere: what the router can return. */
function withoutPrototype<T>(value: T): T {
  if (Array.isArray(value)) return value.map(withoutPrototype) as T
  if (value === null || typeof value !== 'object') return value
  const copy = Object.create(null) as Record<string, unknown>
  for (const [key, inner] of Object.entries(value)) copy[key] = withoutPrototype(inner)
  return copy as T
}

const filter = withoutPrototype({
  account_category: 'ch',
  report_type: 'Executie bugetara agregata la nivel de ordonator principal',
  entity_cuis: ['4305857'],
  report_period: { type: 'YEAR', selection: { interval: { start: '2020', end: '2024' } } },
  exclude: { functional_prefixes: ['51'] },
})

const lineItems = {
  id: 's1',
  type: 'line-items-aggregated-yearly',
  enabled: true,
  label: 'Cheltuieli',
  unit: 'RON',
  config: { color: '#000', showDataLabels: false },
  createdAt: '',
  updatedAt: '',
  filter,
} as unknown as SeriesConfiguration

// Typed as the display's own prop, which newer schemas narrow to a commitments series.
const commitments = { ...lineItems, id: 's2', type: 'commitments-analytics', metric: 'CREDITE_ANGAJAMENT' } as unknown as Parameters<typeof CommitmentsSeriesFilter>[0]['series']

describe('filter displays fed objects without a prototype', () => {
  it('shows a budget series’ filters, exclusions included', () => {
    render(<LineItemsAggregatedYearlySeriesFilter series={lineItems} />)
    expect(screen.getByText('4305857')).toBeInTheDocument()
    expect(screen.getByText('51')).toBeInTheDocument()
  })

  it('shows a commitments series’ filters', () => {
    render(<CommitmentsSeriesFilter series={commitments} />)
    expect(screen.getByText('4305857')).toBeInTheDocument()
  })
})
