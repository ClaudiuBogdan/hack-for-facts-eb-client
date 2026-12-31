import { beforeEach, describe, expect, it, vi } from 'vitest'
import { isNotFound } from '@tanstack/react-router'

/** A short link the service does not know is a 404; one it could not be asked about may be fine: a 503, never "expired". */
const page = vi.hoisted(() => ({ server: true, setStatus: vi.fn() }))
vi.mock('@tanstack/react-start/server', () => ({ setResponseStatus: page.setStatus }))
vi.mock('@/lib/ssr/loader-blocking', () => ({ shouldBlockLoaderForSsr: () => page.server }))
vi.mock('@/lib/auth', () => ({ hasAuthSession: async () => false }))
vi.mock('@/config/env', () => ({ env: {}, getSiteUrl: () => 'https://transparenta.eu', getApiBaseUrl: () => 'https://api.test' }))
vi.spyOn(console, 'error').mockImplementation(() => undefined)

const { Route } = await import('./share.$code')
const load = async () => {
  const { loader } = Route.options as unknown as { readonly loader: (input: object) => Promise<unknown> }
  return loader({ params: { code: 'abc123' }, context: { siteUrl: 'https://transparenta.eu' } })
}
const serviceSays = (answer: () => Response | Promise<Response>) => {
  const asked = vi.fn(async (_address: string) => answer())
  vi.stubGlobal('fetch', asked)
  return asked
}

describe('/share/$code', () => {
  beforeEach(() => {
    page.server = true
    page.setStatus.mockReset()
  })

  it.each([404, 400])('is not found when the service answers %i', async (status) => {
    const asked = serviceSays(() => new Response('{"ok":false}', { status }))
    expect(isNotFound(await load().catch((error: unknown) => error))).toBe(true)
    expect(asked).toHaveBeenCalledExactlyOnceWith('https://api.test/api/v1/short-links/abc123', expect.anything())
    expect(page.setStatus).not.toHaveBeenCalled()
  })

  it.each([
    ['an error', () => new Response('bad gateway', { status: 502 })],
    ['too many requests', () => new Response('{}', { status: 429 })],
    ['words nobody can read', () => new Response('<html>', { status: 200 })],
    ['nothing at all', () => Promise.reject(new TypeError('fetch failed'))],
  ])('is a 503 when the service answers with %s, and the browser asks again', async (_what, answer) => {
    const asked = serviceSays(answer)
    expect(await load()).toEqual({ recordUnread: true })
    expect(asked).toHaveBeenCalledOnce()
    expect(page.setStatus).toHaveBeenCalledExactlyOnceWith(503)
    // In the browser a second failure is the page's error, with its own way to try again.
    page.server = false
    const error = await load().catch((failure: unknown) => failure)
    expect(error).toBeInstanceOf(Error)
    expect(isNotFound(error)).toBe(false)
  })

  it('is a 503 after five seconds without an answer, and waits longer only in the browser', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    try {
      const asked = vi.fn((_address: string, init?: RequestInit) => new Promise<Response>((_, reject) => init?.signal?.addEventListener('abort', () => reject(init.signal!.reason as Error))))
      vi.stubGlobal('fetch', asked)
      const answer = load()
      await vi.advanceTimersByTimeAsync(4_999)
      expect(asked.mock.lastCall?.[1]?.signal?.aborted).toBe(false)
      expect(page.setStatus).not.toHaveBeenCalled()
      await vi.advanceTimersByTimeAsync(1)
      expect(await answer).toEqual({ recordUnread: true })
      expect(page.setStatus).toHaveBeenCalledExactlyOnceWith(503)

      page.server = false
      void load()
      await vi.advanceTimersByTimeAsync(0)
      expect(asked.mock.lastCall?.[1]?.signal).toBeUndefined()
    } finally {
      vi.useRealTimers()
    }
  })

  it('opens a link the service knows', async () => {
    serviceSays(() => Response.json({ ok: true, data: { url: 'https://transparenta.eu/entities/4305857' } }))
    expect(await load()).toMatchObject({ redirectUrl: expect.stringContaining('/entities/4305857') })
  })
})
