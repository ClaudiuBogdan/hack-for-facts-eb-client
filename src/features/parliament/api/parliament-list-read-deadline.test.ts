/** The lists' own reads carry the server's deadline (`server-read-deadline.ts`), as the hub's reads do; in the browser they carry none. */
import { afterEach, describe, expect, it, vi } from 'vitest'

const graphqlQuery = vi.fn()
vi.mock('@/lib/graphql/graphql-client', async (original) => ({
  ...(await original<typeof import('@/lib/graphql/graphql-client')>()),
  graphqlQuery: (...args: unknown[]) => graphqlQuery(...args) as unknown,
}))
vi.mock('../lib/mock-mode', () => ({ isParliamentMockEnabled: () => false }))

const { fetchCommitteesList } = await import('./committees-list-api')
const { fetchParliamentStenogramSessionsLive } = await import('./parliament-stenograms-api.live')
const { fetchTranscriptReach } = await import('./transcript-reach-api')

const READS: readonly (readonly [string, () => Promise<unknown>])[] = [
  ['ParliamentCommitteesList', () => fetchCommitteesList({ sort: 'LEGISLATURE_DESC', first: 1000 })],
  ['parliamentStenogramSessions', () => fetchParliamentStenogramSessionsLive()],
  ['ParliamentTranscriptReach', () => fetchTranscriptReach('2026-12-02')],
]

/** What the read handed the transport; the answer itself is not this test's. */
async function signalOf(read: () => Promise<unknown>): Promise<unknown> {
  graphqlQuery.mockReset().mockResolvedValue({})
  await read().catch(() => undefined)
  expect(graphqlQuery).toHaveBeenCalledTimes(1)
  return (graphqlQuery.mock.calls[0]?.[2] as { readonly signal?: AbortSignal }).signal
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe("the lists' reads", () => {
  it.each(READS)('%s: under the deadline on the server', async (_operation, read) => {
    vi.useFakeTimers()
    vi.stubGlobal('window', undefined)
    const signal = (await signalOf(read)) as AbortSignal
    expect(signal).toBeInstanceOf(AbortSignal)
    expect(signal.aborted).toBe(false)
    await vi.advanceTimersByTimeAsync(5_000)
    expect(signal.aborted).toBe(true)
  })

  it.each(READS)('%s: as before in the browser', async (_operation, read) => {
    expect(await signalOf(read)).toBeUndefined()
  })
})
