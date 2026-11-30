import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createTestQueryClient, render, screen, waitFor } from '@/test/test-utils'
import { contest, day, event, result } from '@/features/elections/test/catalog-fixtures'
import { electionResultQueryOptions } from '@/features/elections/hooks/use-elections-catalog'
import { LatestPanel } from './principal'

const { fetchElectionContests, fetchElectionResult, fetchTurnoutDays } = vi.hoisted(() => ({
  fetchElectionContests: vi.fn(),
  fetchElectionResult: vi.fn(),
  fetchTurnoutDays: vi.fn(),
}))
vi.mock('@/features/elections/api/elections-catalog-api', () => ({ fetchElectionContests, fetchElectionResult }))
vi.mock('@/features/elections/analytics/api/elections-analytics-api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/elections/analytics/api/elections-analytics-api')>()),
  fetchTurnoutDays,
}))

const eventKey = 'ro:referendum:2026:2026-06-14'
const occurrenceKey = eventKey + ':2026-06-14'
const office = 'referendum:q1'
const question = contest({
  eventKey, occurrenceKey, office, contestKey: occurrenceKey + ':' + office + ':uat:119386',
  jurisdiction: { placeKey: 'uat:119386', placeType: 'uat', name: 'SÂNGER', countyCode: 'MS', countyName: 'MUREȘ', sirutaCode: '119386' },
})
const ballot = day('2026-06-14', { eventKey, occurrenceKey, offices: [{ office, contests: 1 }] })
const edition = event({ eventKey, family: 'referendum', year: 2026, occurrences: [ballot] })

beforeEach(() => {
  fetchElectionContests.mockReset().mockResolvedValue({ total: 1, hasMore: false, items: [question] })
  fetchElectionResult.mockReset()
  fetchTurnoutDays.mockReset().mockResolvedValue([])
})

describe('latest referendum ballot', () => {
  it('shows the API rate with the commune and links to the actual date', async () => {
    fetchElectionResult.mockResolvedValue(result({ participation: { percent: '65.17', numerator: '1149', denominator: '1763', basis: 'registered_same_scope' } }))
    render(<LatestPanel events={[edition]} />, { queryClient: createTestQueryClient() })
    expect(await screen.findByText(/65[.,]17\s*%/)).toBeInTheDocument()
    expect(screen.getByRole('link')).toHaveTextContent('SÂNGER')
    expect(screen.getByRole('link')).toHaveAttribute('href', '/alegeri/ro%3Areferendum%3A2026%3A2026-06-14?data=2026-06-14')
    expect(fetchElectionResult).toHaveBeenCalledWith(expect.objectContaining({ contestKey: question.contestKey, jurisdiction: question.jurisdiction, activatedAt: edition.publication.activatedAt }), expect.any(AbortSignal))
  })

  it('preserves an unavailable rate, even when turnout counts exist', async () => {
    const client = createTestQueryClient()
    fetchElectionResult.mockResolvedValue(result({ participation: null }))
    render(<LatestPanel events={[edition]} />, { queryClient: client })
    const key = electionResultQueryOptions({ ...question, activatedAt: edition.publication.activatedAt }).queryKey
    await waitFor(() => expect(client.getQueryState(key)?.status).toBe('success'))
    expect(screen.getByRole('link')).toHaveTextContent('—')
  })

  it('resolves the contest again on a changed publication and preserves zero', async () => {
    const replacement = { ...question, jurisdiction: { ...question.jurisdiction, name: 'Sânger' } }
    fetchElectionContests.mockResolvedValueOnce({ total: 1, hasMore: false, items: [question] })
      .mockResolvedValueOnce({ total: 1, hasMore: false, items: [replacement] })
    fetchElectionResult.mockResolvedValueOnce(result({ participation: null })).mockResolvedValueOnce(result({
      participation: { percent: '0.00', numerator: '0', denominator: '1763', basis: 'registered_same_scope' },
    }))
    const client = createTestQueryClient()
    const page = render(<LatestPanel events={[edition]} />, { queryClient: client })
    await waitFor(() => expect(fetchElectionResult).toHaveBeenCalledTimes(1))
    const next = { ...edition, publication: { activatedAt: '2026-11-29T12:00:00Z' } }
    page.rerender(<LatestPanel events={[next]} />)
    expect(await screen.findByText(/^0[.,]00\s*%$/)).toBeInTheDocument()
    expect(screen.getByRole('link')).toHaveTextContent('Sânger')
    expect(fetchElectionContests).toHaveBeenCalledTimes(2)
  })

  it('keeps the event link without choosing a question for a multi-question ballot', () => {
    const multiple = { ...edition, occurrences: [{ ...ballot, offices: [...ballot.offices, { office: 'referendum:q2', contests: 1 }] }] }
    render(<LatestPanel events={[multiple]} />, { queryClient: createTestQueryClient() })
    expect(screen.getByRole('link')).toHaveTextContent('—')
    expect(fetchElectionContests).not.toHaveBeenCalled()
    expect(fetchElectionResult).not.toHaveBeenCalled()
  })
})

describe('latest national ballot day (owner, 29 November 2026: a rate only where served)', () => {
  const runoffKey = 'ro:presidential:2025'
  const runoff = event({ eventKey: runoffKey, family: 'presidential', year: 2025, occurrences: [day('2025-05-18', { eventKey: runoffKey, occurrenceKey: 'ro:presidential:2025:2025-05-18', round: 'r2' })] })
  const served = { key: 'p2025b', registered: 18_000_000, notes: [], abroad: null, abroadShare: null, unchecked: false }

  it('shows how many voted where the API serves no rate', async () => {
    fetchTurnoutDays.mockResolvedValue([{ ...served, voted: 11_640_000, rate: null }])
    render(<LatestPanel events={[runoff]} />, { queryClient: createTestQueryClient() })
    expect(await screen.findByText(/11[.,]64 mil\./)).toBeInTheDocument()
    expect(screen.getByText('au votat')).toBeInTheDocument()
    expect(screen.queryByText(/%/)).not.toBeInTheDocument()
  })

  it('shows the rate where the API serves one', async () => {
    fetchTurnoutDays.mockResolvedValue([{ ...served, voted: 11_640_000, rate: 0.6472 }])
    render(<LatestPanel events={[runoff]} />, { queryClient: createTestQueryClient() })
    expect(await screen.findByText(/64[.,]7\s*%/)).toBeInTheDocument()
  })
})
