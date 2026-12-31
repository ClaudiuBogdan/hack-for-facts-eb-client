import { fireEvent, render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { PnrrSearchState } from '@/schemas/pnrr'
import { makeObservation } from '../../lib/pnrr-api-snapshot.fixture'
import { processPnrrApiObservations } from '../../lib/data-transform'
import { PnrrListDateContext } from '../../lib/pnrr-release-context'
import { buildComparisonModel } from '../../workers/pnrr-query-model'
import { PnrrComparisonsView } from './PnrrComparisonsView'

vi.mock('../../hooks/usePnrrData', () => ({ usePnrrProjectDetail: () => ({ data: undefined, isLoading: false, isError: false }) }))

const { projects } = processPnrrApiObservations([
  makeObservation({ projectKey: 'two', sourceObservationId: 'a', contractTitle: 'Two records', euContributionRon: '900', physicalProgressRatio: 0.9, financialProgressRatio: null, endDate: '2027-01-01' }),
  makeObservation({ projectKey: 'two', sourceObservationId: 'b', contractTitle: 'Two records', euContributionRon: '100', physicalProgressRatio: 0, financialProgressRatio: 0.6, endDate: '2025-06-19', measureCode: 'I9' }),
  makeObservation({ projectKey: 'over', sourceObservationId: 'c', contractTitle: 'Over', euContributionRon: '10', physicalProgressRatio: 1, financialProgressRatio: 1.2, endDate: '2027-01-01' }),
  makeObservation({ projectKey: 'plain', sourceObservationId: 'd', physicalProgressRatio: 0.5, financialProgressRatio: 0.5 }),
])
const setComparisons = vi.fn()
const openProjectPanel = vi.fn()

function show(search: Partial<PnrrSearchState> = {}) {
  const filterState = { search: { view: 'anomalies', ...search }, setComparisons, openProjectPanel, setSearch: vi.fn(), setPagination: vi.fn(), closePanel: vi.fn(), clearFilters: vi.fn() }
  render(
    <PnrrListDateContext value="2026-10-15">
      <PnrrComparisonsView model={buildComparisonModel(projects, search)} filterState={filterState as never} />
    </PnrrListDateContext>,
  )
  return within(screen.getByRole('region', { name: 'Projects' })).queryAllByRole('listitem')
}

describe('PnrrComparisonsView', () => {
  beforeEach(() => vi.clearAllMocks())

  it('names the four comparisons with their counts and adds up neither projects nor money', () => {
    show()
    const comparisons = screen.getByRole('region', { name: 'Comparisons' })

    expect(comparisons).toHaveTextContent('2 of 3 projects appear in at least one comparison')
    expect(within(comparisons).getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      expect.stringMatching(/^Under 30% done, after the end date.*For 1 of them it is 0%: only the report may be missing\.1 project$/),
      expect.stringMatching(/^Payments at 0% done.*1 project$/),
      expect.stringMatching(/^Over 100% paid.*1 project$/),
      expect.stringMatching(/^Paid far ahead of what is done.*1 project$/),
    ])
    expect(comparisons).toHaveTextContent('For 0 projects the ministry has published no financial percentage, and for 1 only for some records.')
    expect(comparisons).not.toHaveTextContent(/EUR|RON|€/)
    expect(screen.getByRole('checkbox', { name: 'Payments at 0% done' })).toHaveAccessibleDescription(/^1 project Technical progress is 0%/)
  })

  it('says one project appears, not appear', () => {
    render(<PnrrComparisonsView model={buildComparisonModel(projects.slice(1), {})} filterState={{ search: { view: 'anomalies' } } as never} />)
    expect(screen.getByRole('region', { name: 'Comparisons' })).toHaveTextContent('1 of 2 projects appears in at least one comparison')
  })

  it('ticks a comparison beside those already chosen, and unticks it', () => {
    show({ comparisons: ['over-100-paid'] })

    fireEvent.click(screen.getByRole('checkbox', { name: 'Payments at 0% done' }))
    expect(setComparisons).toHaveBeenLastCalledWith(['paid-at-zero', 'over-100-paid'])
    fireEvent.click(screen.getByRole('checkbox', { name: 'Over 100% paid' }))
    expect(setComparisons).toHaveBeenLastCalledWith([])
  })

  it('shows with a project the record that raised the comparison and opens its panel', () => {
    const [row] = show()

    expect(row).toHaveTextContent('Done 0%. Paid 60% at the end of October 2025.')
    expect(row).toHaveTextContent("End date: Jun 19, 2025for one of the project's 2 records (measure C12-I9)")
    fireEvent.click(within(row!).getByRole('button', { name: 'Two records' }))
    expect(openProjectPanel).toHaveBeenCalledWith('key:two')
  })

  it('shows each record that raised a comparison with its own figures, the chosen comparison first', () => {
    const { projects: split } = processPnrrApiObservations([
      makeObservation({ projectKey: 'p', sourceObservationId: 'a', physicalProgressRatio: 0.1, financialProgressRatio: null, endDate: '2025-06-19' }),
      makeObservation({ projectKey: 'p', sourceObservationId: 'b', physicalProgressRatio: 1, financialProgressRatio: 1.2, endDate: '2027-01-01', measureCode: 'I9' }),
    ])
    const search = { comparisons: ['over-100-paid' as const] }
    render(<PnrrComparisonsView model={buildComparisonModel(split, search)} filterState={{ search: { view: 'anomalies', ...search } } as never} />)
    const row = within(screen.getByRole('region', { name: 'Projects' })).getByRole('listitem')

    expect(row).toHaveTextContent(/Done 100%\. Paid 120% .*Over 100% paid.*\(measure C12-I9\).*Done 10%\. Financial percentage not published\..*Under 30% done, after the end date.*\(measure C12-I1\)/)
  })

  it('says how to go on when no project is left', () => {
    render(<PnrrComparisonsView model={buildComparisonModel([], {})} filterState={{ search: { view: 'anomalies' } } as never} />)
    expect(screen.getByText('No projects found')).toBeInTheDocument()
  })
})
