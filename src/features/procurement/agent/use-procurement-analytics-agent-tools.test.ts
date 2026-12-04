import { QueryClient } from '@tanstack/react-query'
import { describe, expect, it } from 'vitest'
import { recordRow, recordsPage } from './procurement-webmcp.fixture'
import { readRecordsPage } from './use-procurement-analytics-agent-tools'

/**
 * `get_procurement_records` reads the list's first page from the page's own query cache (webmcp-procurement-07): never a
 * read of its own, and a failed or unsettled read is never given as rows.
 */

const KEY = ['procurement-analytics', 'records', 'test'] as const

describe('readRecordsPage', () => {
  it('is pending with nothing in the cache, and reads nothing itself', () => {
    const client = new QueryClient()
    expect(readRecordsPage(client, KEY)).toEqual({ status: 'pending' })
    expect(client.getQueryCache().getAll()).toHaveLength(0)
  })

  it('gives the rows the cache holds, settled', () => {
    const client = new QueryClient()
    const page = recordsPage([recordRow()])
    client.setQueryData(KEY, page)
    expect(readRecordsPage(client, KEY)).toEqual({ status: 'ready', data: page, fetching: false })
  })

  it('says a list being read again is refreshing, the rows on screen still given', async () => {
    const client = new QueryClient()
    const page = recordsPage([recordRow()])
    client.setQueryData(KEY, page)
    let release: (value: ReturnType<typeof recordsPage>) => void = () => undefined
    const refetch = client.fetchQuery({ queryKey: KEY, queryFn: () => new Promise((resolve) => (release = resolve)), staleTime: 0 })
    expect(readRecordsPage(client, KEY)).toEqual({ status: 'ready', data: page, fetching: true })
    release(page)
    await refetch
    expect(readRecordsPage(client, KEY)).toMatchObject({ status: 'ready', fetching: false })
  })

  it('is an error when the read failed, even with older rows kept', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    client.setQueryData(KEY, recordsPage([recordRow()]))
    await client.fetchQuery({ queryKey: KEY, queryFn: () => Promise.reject(new Error('down')), staleTime: 0 }).catch(() => undefined)
    expect(readRecordsPage(client, KEY)).toEqual({ status: 'error' })
  })
})
