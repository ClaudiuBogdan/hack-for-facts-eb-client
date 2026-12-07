import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@/test/test-utils'
import type { PublicInstitutionsState } from '../hooks/use-public-institutions-page'

/**
 * One „nothing here" on the page (owner, 7 December 2026): when the selection holds no institution, the ranking's
 * message is the only one — the figures and the breakdown, each empty, are not drawn, nor the bar's links to them.
 */

vi.mock('./public-institutions-head', () => ({ PublicInstitutionsHead: () => <div data-testid="head" /> }))
vi.mock('./public-institutions-ranking', () => ({ PublicInstitutionsRanking: () => <div data-testid="ranking" /> }))
vi.mock('./public-institutions-breakdown', () => ({ PublicInstitutionsBreakdown: () => <div data-testid="breakdown" /> }))
vi.mock('./public-institutions-figures', () => ({
  PublicInstitutionsFigures: () => <div data-testid="figures" />,
  PublicInstitutionsBar: ({ sections }: { readonly sections?: boolean }) => <div data-testid="bar" data-sections={String(sections ?? true)} />,
}))
vi.mock('@/components/filters/EntityAnalyticsFilter', () => ({ EntityAnalyticsFilter: () => null }))
const jumps = vi.hoisted(() => ({ fn: vi.fn() }))
vi.mock('../lib/public-institutions-anchors', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../lib/public-institutions-anchors')>()),
  jumpTo: (id: string) => jumps.fn(id),
}))

const { PublicInstitutionsView } = await import('./public-institutions-page')

function state(ranking: Partial<PublicInstitutionsState['ranking']>, view = 'table'): PublicInstitutionsState {
  return {
    view,
    reports: 'principal',
    perCapita: false,
    coverage: null,
    locale: 'ro',
    filtersOpen: false,
    currency: 'RON',
    selection: { filter: {} },
    setFiltersOpen: vi.fn(),
    ranking: { data: undefined, isError: false, error: null, ...ranking },
  } as unknown as PublicInstitutionsState
}

const empty = { data: { nodes: [], pageInfo: { totalCount: 0, hasNextPage: false, hasPreviousPage: false } } }
const full = { data: { nodes: [{}], pageInfo: { totalCount: 1, hasNextPage: false, hasPreviousPage: false } } }

describe('PublicInstitutionsView', () => {
  it('shows only the ranking’s message when the selection holds no institution', () => {
    render(<PublicInstitutionsView page={state(empty as never)} />)
    expect(screen.getByTestId('ranking')).toBeInTheDocument()
    expect(screen.queryByTestId('figures')).not.toBeInTheDocument()
    expect(screen.queryByTestId('breakdown')).not.toBeInTheDocument()
    expect(screen.getByTestId('bar')).toHaveAttribute('data-sections', 'false')
  })

  it('draws every part when there are institutions, and while the ranking is still read', () => {
    for (const ranking of [full, { data: undefined }]) {
      const { unmount } = render(<PublicInstitutionsView page={state(ranking as never)} />)
      expect(screen.getByTestId('figures')).toBeInTheDocument()
      expect(screen.getByTestId('breakdown')).toBeInTheDocument()
      expect(screen.getByTestId('bar')).toHaveAttribute('data-sections', 'true')
      unmount()
    }
  })

  it('draws every part when the last read failed, even after an empty one: the error is not an empty selection', () => {
    render(<PublicInstitutionsView page={state({ ...empty, isError: true, error: new Error('down') } as never)} />)
    expect(screen.getByTestId('figures')).toBeInTheDocument()
    expect(screen.getByTestId('breakdown')).toBeInTheDocument()
  })

  it('keeps an old line-items link’s jump to the breakdown until the breakdown is drawn', () => {
    jumps.fn.mockClear()
    const { rerender } = render(<PublicInstitutionsView page={state(empty as never, 'line-items')} />)
    expect(jumps.fn).not.toHaveBeenCalled()
    rerender(<PublicInstitutionsView page={state(full as never, 'line-items')} />)
    expect(jumps.fn).toHaveBeenCalledTimes(1)
    expect(jumps.fn).toHaveBeenCalledWith('structura')
  })
})
