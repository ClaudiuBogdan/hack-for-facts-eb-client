import { QueryClient } from '@tanstack/react-query'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { votesBrowseKey } from '../hooks/parliament-hub-queries'
import { votesListRead } from '../lib/votes-register'
import { loadSearchableList, parliamentListHeaders } from '../seo/parliament-list-loader'
import { seedParliamentList, seedSearchedVotes } from './parliament-list-ssr'

const read = vi.hoisted(() => vi.fn())
vi.mock('./parliament-api', async (original) => ({
  ...(await original<typeof import('./parliament-api')>()),
  fetchParliamentVotes: read,
}))
const bills = vi.hoisted(() => ({ list: vi.fn(), counts: vi.fn() }))
vi.mock('./parliament-bills-list-api', async (original) => ({
  ...(await original<typeof import('./parliament-bills-list-api')>()),
  fetchParliamentBillsList: bills.list,
  fetchParliamentBillStatusCounts: bills.counts,
}))
vi.mock('@/lib/ssr/loader-blocking', () => ({ shouldBlockLoaderForSsr: () => true }))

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
    expect(read.mock.calls).toEqual(Array.from({ length: 2 }, () => [{ q: '555/2025', pageSize: 50 }, undefined, expect.any(AbortSignal)]))
    expect(two.getQueryData(votesBrowseKey(votesListRead({ q: '555/2025' })))).toEqual({ pages: [page], pageParams: [undefined] })

    vi.useFakeTimers()
    read.mockReturnValue(new Promise(() => {}))
    const late = new QueryClient()
    const result = seedSearchedVotes(late, search)
    await vi.advanceTimersByTimeAsync(2_000)
    expect(await result).toBe(false)
    expect(late.getQueryCache().getAll()).toEqual([])
    await vi.advanceTimersByTimeAsync(8_000)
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
    // A read that never ends gives its place back, and is told so.
    const signals = read.mock.calls.map((call) => call[2] as AbortSignal)
    expect(signals.some((signal) => signal.aborted)).toBe(false)
    await vi.advanceTimersByTimeAsync(8_000)
    expect(signals.every((signal) => signal.aborted)).toBe(true)
    read.mockReset().mockResolvedValue({ votes: [], hasNextPage: false, pageSize: 50 })
    expect(await Promise.all(Array.from({ length: 8 }, (_, i) => seedSearchedVotes(new QueryClient(), { q: `lege ${String(i)}` })))).not.toContain(false)
  })

  it.each<readonly [string, { readonly list: () => Promise<unknown>; readonly counts: () => Promise<unknown> }]>([
    ['the list', { list: () => new Promise(() => undefined), counts: async () => null }],
    ['the count by stage', { list: async () => ({ bills: [], total: 0 }), counts: () => new Promise(() => undefined) }],
  ])('leaves a search of bills out of every shared cache when %s is late', async (_which, late) => {
    vi.useFakeTimers()
    bills.list.mockReset().mockImplementation(late.list)
    bills.counts.mockReset().mockImplementation(late.counts)
    const loaded = loadSearchableList('proiecte', new QueryClient(), false, { q: '555/2025', billLocation: 'promulgat', sortBy: 'title_asc' })
    await vi.advanceTimersByTimeAsync(2_000)
    expect(await loaded).toEqual({ complete: false })
    expect(parliamentListHeaders((await loaded).complete)).toMatchObject({ 'Cache-Control': expect.not.stringContaining('public'), 'CDN-Cache-Control': 'no-store' })
    expect(bills.list.mock.calls[0]?.[1]).toBeInstanceOf(AbortSignal)
    // The counts are of every stage: the read the browser makes, without the stage, the order and the page.
    expect(bills.counts.mock.calls[0]).toEqual([{ q: '555/2025' }, expect.any(AbortSignal)])
    await vi.advanceTimersByTimeAsync(8_000)
  })
})
