import { describe, expect, it, vi } from 'vitest'
import { createTestQueryClient } from '@/test/test-utils'
import { day, event, pageOf, result } from '../../test/catalog-fixtures'
import { fetchElectionContests, fetchElectionEvent, fetchElectionResult } from '../../api/elections-catalog-api'
import { prefetchElection } from './prefetch-election'

vi.mock('../../api/elections-catalog-api', () => ({ fetchElectionEvent: vi.fn(), fetchElectionEvents: vi.fn(), fetchElectionContests: vi.fn(), fetchElectionContest: vi.fn(), fetchElectionResult: vi.fn() }))

describe('a visitor’s next election page', () => {
  it('starts its results once the record names them, and its contests only where the list is asked for', async () => {
    const held = event({ eventKey: 'ro:presidential:2019', family: 'presidential', year: 2019, occurrences: [day('2019-11-24', { occurrenceKey: 'ro:presidential:2019:2019-11-24', offices: [{ office: 'president', contests: 1 }] })] })
    vi.mocked(fetchElectionEvent).mockResolvedValue(held)
    vi.mocked(fetchElectionResult).mockResolvedValue(result())
    vi.mocked(fetchElectionContests).mockResolvedValue(pageOf([]))
    await prefetchElection(createTestQueryClient(), held.eventKey, {})
    expect(fetchElectionResult).toHaveBeenCalledOnce()
    expect(fetchElectionContests).not.toHaveBeenCalled()
    await prefetchElection(createTestQueryClient(), held.eventKey, { functie: 'president' })
    expect(fetchElectionContests).toHaveBeenCalledWith('ro:presidential:2019:2019-11-24', { functie: 'president' }, expect.any(AbortSignal))
  })

  it('reads nothing more for an event the API does not have', async () => {
    vi.clearAllMocks()
    vi.mocked(fetchElectionEvent).mockResolvedValue(null)
    await prefetchElection(createTestQueryClient(), 'ro:presidential:1999', {})
    expect(fetchElectionResult).not.toHaveBeenCalled()
  })
})
