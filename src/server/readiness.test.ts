import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const site = vi.hoisted(() => ({ fetch: vi.fn<(address: string) => Promise<Response>>() }))
vi.mock('nitro/app', () => ({ serverFetch: site.fetch }))

/** A server that has just started: the module's own state is new. */
async function startServer() {
  vi.resetModules()
  const { default: readiness } = await import('./readiness')
  return () => readiness.fetch(new Request('http://localhost/readyz'))
}

/** A server whose wait for the figures is over. */
async function runningServer() {
  const check = await startServer()
  await check()
  await vi.waitFor(() => expect(log).toHaveBeenCalled())
  return check
}

const log = vi.fn()
const apiSays = (answer: () => Response | Promise<Response>) => {
  const fetchApi = vi.fn(async () => answer())
  vi.stubGlobal('fetch', fetchApi)
  return fetchApi
}

beforeEach(() => {
  log.mockReset()
  vi.spyOn(process.stderr, 'write').mockImplementation((line) => {
    if (String(line).includes('transparenta.start.figures')) log(line)
    return true
  })
  site.fetch.mockReset().mockImplementation(async () => new Response('{}'))
  vi.stubEnv('INTERNAL_API_URL', 'http://api.internal')
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

describe('web readiness', () => {
  it('uses the internal API and requires an explicit ready result', async () => {
    vi.stubEnv('INTERNAL_API_URL', 'http://api.internal/')
    const fetchApi = apiSays(() => Response.json({ ready: true }))
    const check = await runningServer()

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
    apiSays(() => new Response(body, { status }))
    expect((await (await runningServer())()).status).toBe(503)
  })

  it('returns 503 when the internal path cannot be reached', async () => {
    apiSays(() => Promise.reject(new Error('connection failed')))
    const result = await (await runningServer())()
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
  const notReady = async () => Response.json({ ready: false })
  const alive = async () => Response.json({ status: 'ok' })
  const refused = async () => new Response('{}', { status: 403 })
  const unreachable = async (): Promise<Response> => { throw new Error('connection failed') }

  it('waits until the API is ready, then asks only whether it answers', async () => {
    const answers = { ready: notReady, live: alive }
    const { asked } = api(answers)
    const check = await runningServer()
    // An API that answers is not enough to begin with.
    expect((await check()).status).toBe(503)
    answers.ready = ready
    expect((await check()).status).toBe(200)
    expect(asked).toEqual(['/api/v1/ready', '/api/v1/live', '/api/v1/ready', '/api/v1/live'])

    // Its database is slow or away: not ready any more, and still there.
    answers.ready = unreachable
    asked.length = 0
    for (let i = 0; i < 3; i++) expect((await check()).status).toBe(200)
    expect(asked).toEqual(['/api/v1/live', '/api/v1/live', '/api/v1/live'])
  })

  it.each([
    ['is refused', refused],
    ['gets no answer', unreachable],
  ])('is not ready for the first time while the question it asks from then on %s', async (_what, blocked) => {
    const answers = { ready, live: blocked }
    api(answers)
    const check = await runningServer()
    for (let i = 0; i < 3; i++) expect((await check()).status).toBe(503)

    // The good half of a failed check is not kept: both must come together, however often each has come alone.
    answers.ready = notReady
    answers.live = alive
    for (let i = 0; i < 2; i++) expect((await check()).status).toBe(503)
    answers.ready = ready
    expect((await check()).status).toBe(200)
  })

  it.each([
    ['ready', 'live', ready, notReady, alive],
    ['live', 'ready', alive, refused, ready],
  ] as const)('ends an answer of /%s that comes after /%s has failed, and counts it for nothing', async (late, other, good, bad, otherGood) => {
    let finish = (_answer: Response): void => undefined
    const answers = { ready: unreachable, live: unreachable }
    answers[late] = () => new Promise<Response>((resolve) => { finish = resolve })
    const { asked, given } = api(answers)
    const check = await runningServer()
    expect((await check()).status).toBe(503)
    finish(await good())
    await vi.waitFor(() => expect(given.map(({ bodyUsed }) => bodyUsed)).toEqual([true]))

    // The other question gets its good answer only now, when this one no longer does.
    answers[late] = bad
    answers[other] = otherGood
    for (let i = 0; i < 2; i++) {
      asked.length = 0
      expect((await check()).status).toBe(503)
      expect(asked).toEqual(['/api/v1/ready', '/api/v1/live'])
    }
  })

  it.each([
    ['cannot be reached', unreachable],
    ['answers with an error', async () => new Response('{}', { status: 502 })],
  ])('takes no visitors while the API %s, and takes them again after', async (_what, gone) => {
    const answers = { ready, live: alive }
    api(answers)
    const check = await runningServer()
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
    let finish = (_answer: Response): void => undefined
    const answers = { ready: () => new Promise<Response>((resolve) => { finish = resolve }), live: alive }
    const { asked } = api(answers)
    const check = await runningServer()
    const slow = check()
    await vi.waitFor(() => expect(asked).toHaveLength(2))
    answers.ready = ready
    expect((await check()).status).toBe(200)
    finish(Response.json({ ready: false }))
    expect((await slow).status).toBe(503)

    asked.length = 0
    expect((await check()).status).toBe(200)
    expect(asked).toEqual(['/api/v1/live'])
  })

  it('ends every answer it was given', async () => {
    const answers = { ready: async () => new Response('{"ready":false}', { status: 503 }), live: alive }
    const { given } = api(answers)
    const check = await runningServer()
    await check()
    answers.ready = ready
    await check()
    await check()
    answers.live = async () => new Response('{}', { status: 502 })
    await check()
    expect(given.map(({ status, bodyUsed }) => [status, bodyUsed])).toEqual([[503, true], [200, true], [200, true], [200, true], [200, true], [502, true]])
  })

  it('fails closed without an internal API and never falls back to the public API', async () => {
    vi.stubEnv('INTERNAL_API_URL', '')
    const fetchApi = apiSays(() => Response.json({ ready: true }))
    const check = await startServer()

    expect((await check()).status).toBe(503)
    expect(fetchApi).not.toHaveBeenCalled()
    expect(site.fetch).not.toHaveBeenCalled()
  })
})

describe('a server that has just started', () => {
  beforeEach(() => void apiSays(() => Response.json({ ready: true })))

  it('is not ready until it holds the figures of /pnrr, says so at once, and asks for them once', async () => {
    let loaded = (_response: Response): void => undefined
    site.fetch.mockImplementation(() => new Promise((resolve) => { loaded = resolve }))
    const check = await startServer()

    // Each check is answered while the read is still on its way.
    for (let i = 0; i < 3; i++) expect((await check()).status).toBe(503)
    loaded(new Response('{}'))
    await vi.waitFor(async () => expect((await check()).status).toBe(200))
    expect((await check()).status).toBe(200)
    expect(site.fetch.mock.calls).toEqual([['http://localhost/api/pnrr/overview']])
  })

  it.each([
    ['an error', async () => new Response('{}', { status: 502 })],
    ['a release that withholds its figures', async () => new Response('{}', { status: 503 })],
    ['no answer at all', () => Promise.reject(new Error('down'))],
  ])('is ready at once when the read ends with %s: no figures will come of waiting', async (_what, answer) => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    site.fetch.mockImplementation(answer)
    const check = await startServer()

    expect((await check()).status).toBe(503)
    // Only what is already due runs: no time passes (`vi.waitFor` would move the clock).
    await vi.advanceTimersByTimeAsync(0)
    expect((await check()).status).toBe(200)
    expect(log.mock.calls).toEqual([[expect.stringMatching(/^\{"event":"transparenta\.start\.figures","outcome":"failed","seconds":\d+\.\d\}\n$/u)]])
  })

  it('waits 30 seconds and no more for figures that do not come, and stays ready when they come later', async () => {
    vi.useFakeTimers()
    let loaded = (_response: Response): void => undefined
    site.fetch.mockImplementation(() => new Promise((resolve) => { loaded = resolve }))
    const check = await startServer()

    expect((await check()).status).toBe(503)
    vi.advanceTimersByTime(29_999)
    expect((await check()).status).toBe(503)
    vi.advanceTimersByTime(1)
    expect((await check()).status).toBe(200)
    loaded(new Response('{}', { status: 502 }))
    await vi.advanceTimersByTimeAsync(5_000)
    expect((await check()).status).toBe(200)
    // One line per start: how long, and how it ended.
    expect(log.mock.calls).toEqual([['{"event":"transparenta.start.figures","outcome":"time_over","seconds":30.0}\n']])
  })

  it('writes one line with the seconds it waited', async () => {
    const check = await runningServer()
    await check()
    expect(log.mock.calls).toEqual([[expect.stringMatching(/^\{"event":"transparenta\.start\.figures","outcome":"loaded","seconds":\d+\.\d\}\n$/u)]])
  })

  it('still answers for the API once the figures are there', async () => {
    apiSays(() => Response.json({ ready: false }))
    expect((await (await runningServer())()).status).toBe(503)
  })
})
