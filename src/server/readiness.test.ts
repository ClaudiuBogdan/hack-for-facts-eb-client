import { afterEach, describe, expect, it, vi } from 'vitest'

import readiness from './readiness'

const check = () => readiness.fetch(new Request('http://localhost/readyz'))

describe('web readiness', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  })

  it('uses the internal API and requires an explicit ready result', async () => {
    vi.stubEnv('INTERNAL_API_URL', 'http://api.internal/')
    const fetchApi = vi.fn(async () => Response.json({ ready: true }))
    vi.stubGlobal('fetch', fetchApi)

    const result = await check()
    expect(result.status).toBe(200)
    expect(result.headers.get('cache-control')).toBe('no-store')
    expect(fetchApi).toHaveBeenCalledWith(
      new URL('http://api.internal/api/v1/ready'),
      expect.objectContaining({ redirect: 'error', signal: expect.any(AbortSignal) }),
    )
  })

  it.each([
    [503, '{"ready":false}'],
    [200, '{"ready":false}'],
    [200, 'unexpected HTML'],
  ])('returns 503 for upstream status %i and body %s', async (status, body) => {
    vi.stubEnv('INTERNAL_API_URL', 'http://api.internal')
    vi.stubGlobal('fetch', vi.fn(async () => new Response(body, { status })))

    expect((await check()).status).toBe(503)
  })

  it('returns 503 when the internal path cannot be reached', async () => {
    vi.stubEnv('INTERNAL_API_URL', 'http://api.internal')
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('connection failed') }))

    const result = await check()
    expect(result.status).toBe(503)
    expect(await result.text()).toBe('unavailable\n')
  })

  it('fails closed without an internal API and never falls back to the public API', async () => {
    vi.stubEnv('INTERNAL_API_URL', '')
    const fetchApi = vi.fn()
    vi.stubGlobal('fetch', fetchApi)

    expect((await check()).status).toBe(503)
    expect(fetchApi).not.toHaveBeenCalled()
  })
})
