import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ParliamentVotesSearch } from '@/schemas/parliament'

const fetchCounts = vi.hoisted(() => vi.fn())
vi.mock('../api/graphql/votes-kind-counts', () => ({ fetchVoteKindCounts: fetchCounts }))

const { KIND_COUNTS_SETTLE_MS, useVotesKindCounts } = await import('./use-votes-register')

function show(first: ParliamentVotesSearch, enabled = true) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const wrapper = ({ children }: { readonly children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
  return renderHook(({ search }) => useVotesKindCounts(search, enabled), { wrapper, initialProps: { search: first } })
}
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))

describe("the kinds' counts", () => {
  beforeEach(() => {
    vi.useFakeTimers()
    fetchCounts.mockReset().mockImplementation((filters: ParliamentVotesSearch) => Promise.resolve({ of: filters.grupVot ?? 'none' }))
  })
  afterEach(() => vi.useRealTimers())

  it('are read at once when the panel opens, and never while it is closed', async () => {
    show({ chamber: 'camera' })
    await wait(0)
    expect(fetchCounts).toHaveBeenCalledTimes(1)
    show({ chamber: 'camera' }, false)
    await wait(KIND_COUNTS_SETTLE_MS * 2)
    expect(fetchCounts).toHaveBeenCalledTimes(1)
  })

  it('are read once after a row of quick picks, for the last one', async () => {
    const { result, rerender } = show({ chamber: 'camera' })
    await wait(0)
    for (const grupVot of ['PSD', 'USR', 'PNL']) {
      rerender({ search: { chamber: 'camera', grupVot } })
      await wait(KIND_COUNTS_SETTLE_MS / 2)
      // No count of the filters before stands in for the ones in force.
      expect(result.current.data).toBeUndefined()
    }
    expect(fetchCounts).toHaveBeenCalledTimes(1)
    await wait(KIND_COUNTS_SETTLE_MS)
    // The read starts when the filters have settled; its answer needs a turn of its own.
    await wait(0)
    expect(fetchCounts).toHaveBeenCalledTimes(2)
    expect(fetchCounts).toHaveBeenLastCalledWith({ chamber: 'camera', grupVot: 'PNL' })
    expect(result.current.data).toEqual({ of: 'PNL' })
  })

  it('do not wait for a kind or the order, which they do not depend on', async () => {
    const { result, rerender } = show({ chamber: 'camera', grupVot: 'PSD' })
    await wait(0)
    rerender({ search: { chamber: 'camera', grupVot: 'PSD', tipVot: ['legislative'], ordine: 'voteDate_asc' } })
    expect(result.current.data).toEqual({ of: 'PSD' })
    await wait(KIND_COUNTS_SETTLE_MS * 2)
    expect(fetchCounts).toHaveBeenCalledTimes(1)
  })
})
