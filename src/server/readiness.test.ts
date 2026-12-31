import { afterEach, describe, expect, it, vi } from 'vitest'

/** A server that has just started: the module's own state is new. */
async function startServer() {
  vi.resetModules()
  const { default: readiness } = await import('./readiness')
  return () => readiness.fetch(new Request('http://localhost/readyz'))
}
const firstCheck = async () => (await startServer())()

describe('web readiness', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  })

  it('uses the internal API and requires an explicit ready result', async () => {
    vi.stubEnv('INTERNAL_API_URL', 'http://api.internal/')
    const fetchApi = vi.fn(async () => Response.json({ ready: true }))
    vi.stubGlobal('fetch', fetchApi)

    const result = await firstCheck()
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

    expect((await firstCheck()).status).toBe(503)
  })

  it('returns 503 when the internal path cannot be reached', async () => {
    vi.stubEnv('INTERNAL_API_URL', 'http://api.internal')
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('connection failed') }))

    const result = await firstCheck()
    expect(result.status).toBe(503)
    expect(await result.text()).toBe('unavailable\n')
  })

  /** An API by its two addresses: whether it is ready with all it needs, and whether it answers at all. */
  const api = (answers: { ready: () => Promise<Response>; live: () => Promise<Response> }) => {
    const asked: string[] = []
    const given: Response[] = []
    vi.stubGlobal('fetch', vi.fn(async (url: URL) => {
      asked.push(url.pathname)
      const answer = await (url.pathname.endsWith('/live') ? answers.live() : answers.ready())
      given.push(answer)
      return answer
    }))
    return { asked, given }
  }
  const ready = async () => Response.json({ ready: true })
  const alive = async () => Response.json({ status: 'ok' })
  const unreachable = async (): Promise<Response> => { throw new Error('connection failed') }

  it('waits until the API is ready, then asks only whether it answers', async () => {
    vi.stubEnv('INTERNAL_API_URL', 'http://api.internal')
    const answers = { ready: async () => Response.json({ ready: false }), live: alive }
    const { asked } = api(answers)
    const check = await startServer()
    // An API that answers is not enough to begin with.
    expect((await check()).status).toBe(503)
    answers.ready = ready
    expect((await check()).status).toBe(200)
    expect(asked).toEqual(['/api/v1/ready', '/api/v1/ready'])

    // Its database is slow or away: not ready any more, and still there.
    answers.ready = unreachable
    asked.length = 0
    for (let i = 0; i < 3; i++) expect((await check()).status).toBe(200)
    expect(asked).toEqual(['/api/v1/live', '/api/v1/live', '/api/v1/live'])
  })

  it.each([
    ['cannot be reached', unreachable],
    ['answers with an error', async () => new Response('{}', { status: 502 })],
  ])('takes no visitors while the API %s, and takes them again after', async (_what, gone) => {
    vi.stubEnv('INTERNAL_API_URL', 'http://api.internal')
    const answers = { ready, live: alive }
    api(answers)
    const check = await startServer()
    expect((await check()).status).toBe(200)

    // Coming back needs the API's answer alone, not all that stands behind it.
    answers.ready = unreachable
    answers.live = gone
    expect((await check()).status).toBe(503)
    expect((await check()).status).toBe(503)
    answers.live = alive
    expect((await check()).status).toBe(200)
  })

  it('keeps what one check has seen when an earlier one, still waiting, ends otherwise', async () => {
    vi.stubEnv('INTERNAL_API_URL', 'http://api.internal')
    let finish = (_answer: Response): void => undefined
    const answers = { ready: () => new Promise<Response>((resolve) => { finish = resolve }), live: alive }
    const { asked } = api(answers)
    const check = await startServer()
    const slow = check()
    await vi.waitFor(() => expect(asked).toHaveLength(1))
    answers.ready = ready
    expect((await check()).status).toBe(200)
    finish(Response.json({ ready: false }))
    expect((await slow).status).toBe(503)

    asked.length = 0
    expect((await check()).status).toBe(200)
    expect(asked).toEqual(['/api/v1/live'])
  })

  it('ends every answer it was given', async () => {
    vi.stubEnv('INTERNAL_API_URL', 'http://api.internal')
    const answers = { ready: async () => new Response('{"ready":false}', { status: 503 }), live: alive }
    const { given } = api(answers)
    const check = await startServer()
    await check()
    answers.ready = ready
    await check()
    await check()
    answers.live = async () => new Response('{}', { status: 502 })
    await check()
    expect(given.map(({ status, bodyUsed }) => [status, bodyUsed])).toEqual([[503, true], [200, true], [200, true], [502, true]])
  })

  it('fails closed without an internal API and never falls back to the public API', async () => {
    vi.stubEnv('INTERNAL_API_URL', '')
    const fetchApi = vi.fn()
    vi.stubGlobal('fetch', fetchApi)

    expect((await firstCheck()).status).toBe(503)
    expect(fetchApi).not.toHaveBeenCalled()
  })
})
