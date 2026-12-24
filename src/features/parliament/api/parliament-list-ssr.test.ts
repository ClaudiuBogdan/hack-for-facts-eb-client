import { QueryClient } from '@tanstack/react-query'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { votesBrowseKey } from '../hooks/parliament-hub-queries'
import { votesListRead } from '../lib/votes-register'
import { parliamentListHeaders } from '../seo/parliament-list-loader'
import { seedParliamentList, seedSearchedVotes } from './parliament-list-ssr'

const read = vi.hoisted(() => vi.fn())
vi.mock('./parliament-api', async (original) => ({
  ...(await original<typeof import('./parliament-api')>()),
  fetchParliamentVotes: read,
}))

afterEach(() => vi.useRealTimers())

describe('first-page Parliament reads', () => {
  it('stops waiting at two seconds and never caches the failed response', async () => {
    vi.useFakeTimers()
    read.mockImplementationOnce(() => new Promise(() => {}))
    const client = new QueryClient()
    const result = seedParliamentList(client, 'voturi', new Date())
    await vi.advanceTimersByTimeAsync(2_000)
    expect(await result).toBe(false)
    expect(parliamentListHeaders(false)['CDN-Cache-Control']).toBe('no-store')
    expect(client.getQueryCache().getAll()).toHaveLength(0)
    await vi.advanceTimersByTimeAsync(3_001)
    const page = { votes: [], hasNextPage: false, pageSize: 50 }
    read.mockResolvedValueOnce(page)
    expect(await seedParliamentList(client, 'voturi', new Date())).toBe(true)
    expect(read).toHaveBeenLastCalledWith({ pageSize: 50 }, undefined)
    expect(client.getQueryData(votesBrowseKey(votesListRead({})))).toEqual({ pages: [page], pageParams: [undefined] })
  })

  it('reads a search for its address alone, and leaves a late one to the browser', async () => {
    const page = { votes: [], hasNextPage: false, pageSize: 50 }
    read.mockReset().mockResolvedValue(page)
    const search = { q: '555/2025', lang: 'en' }
    const [one, two] = [new QueryClient(), new QueryClient()]
    expect([await seedSearchedVotes(one, search), await seedSearchedVotes(two, search)]).toEqual([true, true])
    expect(read.mock.calls).toEqual([[{ q: '555/2025', pageSize: 50 }, undefined], [{ q: '555/2025', pageSize: 50 }, undefined]])
    expect(two.getQueryData(votesBrowseKey(votesListRead({ q: '555/2025' })))).toEqual({ pages: [page], pageParams: [undefined] })

    vi.useFakeTimers()
    read.mockReturnValue(new Promise(() => {}))
    const late = new QueryClient()
    const result = seedSearchedVotes(late, search)
    await vi.advanceTimersByTimeAsync(2_000)
    expect(await result).toBe(false)
    expect(late.getQueryCache().getAll()).toEqual([])
  })

  it('leaves a list filtered by a group to the browser', async () => {
    read.mockReset()
    for (const search of [{ grupVot: 'PNL' }, { grupVot: 'PNL', chamber: 'camera', from: '2026-01-01' }, { grupVot: 'PNL', alegere: 'pentru', q: 'buget' }]) {
      const queryClient = new QueryClient()
      // Nothing the server was to read is missing: the page is stored as it was before.
      expect(await seedSearchedVotes(queryClient, search), JSON.stringify(search)).toBe(true)
      expect(queryClient.getQueryCache().getAll()).toEqual([])
    }
    expect(read).not.toHaveBeenCalled()
  })

  it('bounds the reads of a search, and leaves the rest to the browser', async () => {
    read.mockReset().mockReturnValue(new Promise(() => {}))
    vi.useFakeTimers()
    const results = Array.from({ length: 9 }, (_, i) => seedSearchedVotes(new QueryClient(), { q: `buget ${String(i)}` }))
    await vi.advanceTimersByTimeAsync(0)
    expect(read.mock.calls.length).toBeLessThanOrEqual(8)
    expect(await results[8]).toBe(false)
    await vi.advanceTimersByTimeAsync(2_000)
    expect(await Promise.all(results)).toEqual(Array.from({ length: 9 }, () => false))
  })
})
