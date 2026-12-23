import { beforeEach, describe, expect, it, vi } from 'vitest'

const graphqlQuery = vi.fn()
vi.mock('@/lib/graphql/graphql-client', () => ({ graphqlQuery: (...args: unknown[]) => graphqlQuery(...args) as unknown }))
const mock = vi.hoisted(() => ({ on: false }))
vi.mock('../lib/mock-mode', () => ({ isParliamentMockEnabled: () => mock.on }))

const { fetchTranscriptReach } = await import('./transcript-reach-api')

const sitting = (sessionDate: string) => ({ edges: [{ node: { sessionDate } }] })
const vote = (voteDate: string | null) => ({ edges: [{ node: { voteDate } }] })

describe("how far each chamber's transcripts and votes go", () => {
  beforeEach(() => {
    graphqlQuery.mockReset()
    mock.on = false
  })

  it('reads six days in one request', async () => {
    graphqlQuery.mockResolvedValue({
      cameraSitting: sitting('2026-12-16'),
      cameraVote: vote('2026-12-22'),
      cameraDueVote: vote('2026-11-25'),
      senatSitting: sitting('2026-11-16'),
      senatVote: vote('2026-12-21'),
      senatDueVote: vote('2026-11-25'),
    })
    expect(await fetchTranscriptReach('2026-12-02')).toEqual({
      camera: { lastSitting: '2026-12-16', lastVote: '2026-12-22', lastDueVote: '2026-11-25' },
      senat: { lastSitting: '2026-11-16', lastVote: '2026-12-21', lastDueVote: '2026-11-25' },
    })
    expect(graphqlQuery).toHaveBeenCalledTimes(1)
    expect(graphqlQuery.mock.calls[0]?.[1]).toEqual({ due: '2026-12-02' })
  })

  it('leaves out what the API does not have', async () => {
    const none = { edges: [] }
    graphqlQuery.mockResolvedValue({ cameraSitting: none, cameraVote: vote(null), cameraDueVote: null, senatSitting: none, senatVote: none, senatDueVote: none })
    expect((await fetchTranscriptReach('2026-12-02'))?.camera).toEqual({ lastSitting: undefined, lastVote: undefined, lastDueVote: undefined })
  })

  it('asks nothing in mock mode', async () => {
    mock.on = true
    expect(await fetchTranscriptReach('2026-12-02')).toBeNull()
    expect(graphqlQuery).not.toHaveBeenCalled()
  })
})
