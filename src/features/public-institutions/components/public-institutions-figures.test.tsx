import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@/test/test-utils'
import type { Coverage, PublicInstitutionsState } from '../hooks/use-public-institutions-page'
import { yearPeriod } from '../lib/public-institutions-selection'
import { PublicInstitutionsBar, PublicInstitutionsFigures } from './public-institutions-figures'

vi.mock('@/lib/api/charts', () => ({
  getChartAnalytics: vi.fn(async () => [{ seriesId: 'total', data: [{ x: '2025', y: 100 }, { x: '2026', y: 110 }] }]),
}))

const page = { sentence: 'Cheltuielile instituțiilor publice, în 2026', income: false } as unknown as PublicInstitutionsState

describe('PublicInstitutionsBar', () => {
  it('offers the jumps to the ranking and the breakdown', () => {
    render(<PublicInstitutionsBar page={page} />)
    expect(screen.getByRole('navigation')).toBeInTheDocument()
  })

  it('with nothing to jump to, has no links and no empty strip on a phone, where its sentence is hidden too', () => {
    const { container } = render(<PublicInstitutionsBar page={page} sections={false} />)
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument()
    const bar = container.firstElementChild
    expect(bar?.className).toMatch(/(^|\s)hidden(\s|$)/u)
    expect(bar?.className).toContain('md:block')
  })
})

describe('the change on the year before', () => {
  function figures(coverage: Coverage) {
    const filter = { account_category: 'ch', report_period: yearPeriod(2026, 2026) }
    const selection = { filter, rankingFilter: filter, measure: 'total', sortBy: 'total_amount', sortOrder: 'desc', page: 1, pageSize: 25, year: 2026 }
    const ranking = { data: { nodes: [], pageInfo: { totalCount: 1, hasNextPage: false, hasPreviousPage: false } } }
    render(<PublicInstitutionsFigures page={{ ...page, selection, coverage, ranking, perCapita: false, locale: 'ro', currency: 'RON' } as unknown as PublicInstitutionsState} />)
  }

  it.each([
    [false, 'anul 2026 e în curs'],
    [true, 'datele pentru 2026 nu sunt încă complete'],
  ])('is not shown for a year that is not whole, and says why (over: %s)', async (ended, reason) => {
    figures({ year: 2026, status: 'partial', ended, lastMonth: null })
    // The amounts are in: the change could be computed, and is not.
    expect(await screen.findByText('110')).toBeInTheDocument()
    expect(screen.getByText(reason)).toBeInTheDocument()
    expect(screen.queryByText(/\+10\s?%/u)).not.toBeInTheDocument()
  })

  it('is shown for a whole year', async () => {
    figures({ year: 2026, status: 'complete' })
    expect(await screen.findByText(/\+10\s?%/u)).toBeInTheDocument()
  })
})
