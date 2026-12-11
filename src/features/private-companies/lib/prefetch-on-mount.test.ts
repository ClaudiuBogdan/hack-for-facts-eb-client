import { QueryClient, QueryObserver } from '@tanstack/react-query'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DA_QUERY_CACHE, removeDaQueriesWhenUnshown } from '@/features/procurement/lib/disclosure-cache'
import { readsAgainOnMount } from './prefetch-on-mount'

/**
 * C3 (owner, 11 December 2026): the company page's first mount takes the read its loader started at the click,
 * rather than reading it again. Any other mount reads again, as DA_QUERY_CACHE's rule says.
 */

const KEY = ['procurement', 'company-procurement', '2816464'] as const
const clients: QueryClient[] = []

function setup() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  clients.push(client)
  const stop = removeDaQueriesWhenUnshown(client.getQueryCache())
  const read = vi.fn(async () => ({ answer: read.mock.calls.length }))
  const options = { queryKey: KEY, queryFn: read, ...DA_QUERY_CACHE }
  const mount = () => {
    const observer = new QueryObserver(client, { ...options, refetchOnMount: readsAgainOnMount })
    const unsubscribe = observer.subscribe(() => undefined)
    return { observer, unsubscribe }
  }
  return { client, read, options, mount, stop }
}

afterEach(() => {
  for (const client of clients.splice(0)) client.clear()
})

describe('readsAgainOnMount', () => {
  it('takes the prefetch on the page’s first mount, with no second read', async () => {
    const { client, read, options, mount } = setup()
    await client.prefetchQuery(options)
    expect(read).toHaveBeenCalledTimes(1)
    const page = mount()
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(read).toHaveBeenCalledTimes(1)
    expect(page.observer.getCurrentResult().data).toEqual({ answer: 1 })
  })

  it('joins a prefetch still in flight', async () => {
    const { client, read, options, mount } = setup()
    const prefetch = client.prefetchQuery(options)
    mount()
    await prefetch
    expect(read).toHaveBeenCalledTimes(1)
  })

  it('reads again when another page already observes the key', async () => {
    const { client, read, options, mount } = setup()
    await client.prefetchQuery(options)
    mount()
    mount()
    await vi.waitFor(() => expect(read).toHaveBeenCalledTimes(2))
  })

  it('reads again on a later visit: the page that showed it is gone, and so is its answer', async () => {
    const { client, read, options, mount } = setup()
    await client.prefetchQuery(options)
    const first = mount()
    first.unsubscribe()
    // Removed once no page shows it (`removeDaQueriesWhenUnshown`), so a later mount finds nothing to take.
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(client.getQueryCache().find({ queryKey: KEY })).toBeUndefined()
    mount()
    await vi.waitFor(() => expect(read).toHaveBeenCalledTimes(2))
  })

  it('never reads the server’s seed again on mount (dataUpdateCount 0), as before', () => {
    const { client, read, mount } = setup()
    // A hydrated seed: data without a read of this tab's own.
    client.getQueryCache().build(client, { queryKey: KEY, ...DA_QUERY_CACHE }, { data: { answer: 0 }, dataUpdateCount: 0, dataUpdatedAt: Date.now(), status: 'success' } as never)
    mount()
    expect(read).not.toHaveBeenCalled()
  })
})
