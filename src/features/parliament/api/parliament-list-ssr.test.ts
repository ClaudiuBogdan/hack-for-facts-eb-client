import { QueryClient } from '@tanstack/react-query'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { votesBrowseKey } from '../hooks/parliament-hub-queries'
import { votesListRead } from '../lib/votes-register'
import { parliamentListHeaders } from '../seo/parliament-list-loader'
import { seedParliamentList } from './parliament-list-ssr'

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
})
