import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * The main page's loader computes the figures' window once and hands it to the reads and to the page (owner, 10 Dec
 * 2026), so the server's render, its seed and the browser's hydration ask under one key.
 */

const routeStub = vi.fn((options: Record<string, unknown>) => options)
vi.mock('@tanstack/react-router', () => ({
  createFileRoute: () => routeStub,
  redirect: vi.fn(),
}))

const blocking = vi.hoisted(() => ({ value: true }))
vi.mock('@/lib/ssr/loader-blocking', () => ({ shouldBlockLoaderForSsr: () => blocking.value }))
vi.mock('@/lib/ssr/page-response', () => ({ readRequestOrigin: () => 'https://example.test' }))

const hub = vi.hoisted(() => ({
  seedParliamentHubForSsr: vi.fn(),
  prefetchParliamentHub: vi.fn(),
}))
vi.mock('@/features/parliament/api/parliament-hub-ssr', async () => ({
  ...(await vi.importActual<typeof import('@/features/parliament/api/parliament-hub-ssr')>('@/features/parliament/api/parliament-hub-ssr')),
  ...hub,
}))

type Loader = (input: { readonly context: { readonly queryClient: unknown } }) => Promise<Record<string, unknown>>
const loaderOf = async () => ((await import('./index')).Route as unknown as { readonly loader: Loader }).loader

const queryClient = { name: 'query client' }

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  // 23:30 UTC on 9 December is 10 December in Bucharest.
  vi.setSystemTime(new Date('2026-12-09T23:30:00Z'))
  hub.seedParliamentHubForSsr.mockReset().mockResolvedValue({ complete: true })
  hub.prefetchParliamentHub.mockReset()
})
afterEach(() => {
  vi.useRealTimers()
})

describe('/parlament loader: the figures’ window', () => {
  it('seeds the server render with the Bucharest day a year back, and returns it to the page', async () => {
    blocking.value = true
    const data = await (await loaderOf())({ context: { queryClient } })

    expect(hub.seedParliamentHubForSsr).toHaveBeenCalledWith(queryClient, '2025-12-10')
    expect(data).toEqual({ complete: true, windowStart: '2025-12-10', siteUrl: 'https://example.test' })
  })

  it('keeps an incomplete seed’s flag beside the window', async () => {
    blocking.value = true
    hub.seedParliamentHubForSsr.mockResolvedValue({ complete: false })
    const data = await (await loaderOf())({ context: { queryClient } })

    expect(data).toMatchObject({ complete: false, windowStart: '2025-12-10' })
  })

  it('starts the same reads in the browser with the same window, and returns at once', async () => {
    blocking.value = false
    const data = await (await loaderOf())({ context: { queryClient } })

    expect(hub.prefetchParliamentHub).toHaveBeenCalledWith(queryClient, '2025-12-10')
    expect(hub.seedParliamentHubForSsr).not.toHaveBeenCalled()
    expect(data).toMatchObject({ complete: true, windowStart: '2025-12-10' })
  })
})
