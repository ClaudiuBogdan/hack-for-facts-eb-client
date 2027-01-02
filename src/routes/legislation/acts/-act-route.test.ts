import { QueryClient } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const NOT_FOUND = { notFound: true }
vi.mock('@tanstack/react-router', () => ({
  createFileRoute: () => (options: Record<string, unknown>) => options,
  notFound: () => NOT_FOUND,
  redirect: (options: Record<string, unknown>) => ({ redirect: options }),
}))
const { fetchLegalActDetail, fetchLegalActAccess } = vi.hoisted(() => ({ fetchLegalActDetail: vi.fn(), fetchLegalActAccess: vi.fn() }))
vi.mock('@/features/legal/api/legal-act-api', () => ({ fetchLegalActDetail }))
vi.mock('@/features/legal/api/legal-act-access-api', () => ({ fetchLegalActAccess }))
// The request: the 503 mark (`markResponseDegraded`) runs as on the server, against this status setter.
const request = vi.hoisted(() => ({ setResponseStatus: vi.fn() }))
vi.mock('@tanstack/react-start/server', () => ({ setResponseStatus: request.setResponseStatus }))
// A server render or the browser, and the SSR deadline on a clock the test moves.
type Deadline = { readonly deadlineMs: number; readonly startedAt: number; readonly now: () => number }
const ssr = vi.hoisted(() => ({ server: false, clock: 0, deadline: undefined as Deadline | undefined }))
vi.mock('@/lib/ssr/loader-blocking', () => ({ shouldBlockLoaderForSsr: () => ssr.server }))
// The limits as the module resolves them from the (pinned) environment, once per render; the act's limit, when there is
// one, runs on the test's clock.
vi.mock('@/features/legal/lib/legal-act-ssr-deadline', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/features/legal/lib/legal-act-ssr-deadline')>()
  return {
    ...actual,
    resolveLegalActSsrLimits: () => {
      const limits = actual.resolveLegalActSsrLimits({ isServer: true })
      return { ...limits, deadline: limits.deadline && ssr.deadline }
    },
  }
})
const log = vi.hoisted(() => ({ verbose: vi.fn(), debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() }))
vi.mock('@/lib/logger', () => ({ createLogger: () => log, logger: log }))

import { legalActDetailFixture } from '@/features/legal/mocks/fixtures/legal-act-detail'
import { buildLegalActSeoSnapshot } from '@/features/legal/seo/legal-act-seo-snapshot'
import { createPublicPageCacheHeaders } from '@/lib/http-cache'
import { Route } from './$actId'

type Head = { readonly meta?: readonly { readonly name?: string; readonly content?: string; readonly title?: string }[]; readonly links?: readonly { readonly rel: string; readonly href: string }[]; readonly scripts?: readonly unknown[] }
type Options = {
  readonly beforeLoad: (input: { readonly params: { readonly actId: string }; readonly location?: { readonly search: object; readonly hash: string } }) => void
  readonly loader: (input: { readonly params: { readonly actId: string }; readonly abortController: AbortController; readonly context: { readonly queryClient: QueryClient } }) => Promise<unknown>
  readonly headers: (input: { readonly loaderData?: unknown }) => Record<string, string>
  readonly head: (input: { readonly loaderData?: unknown; readonly match: { readonly context: { readonly locale: 'ro' | 'en'; readonly siteUrl?: string }; readonly search: object } }) => Head
}
const route = Route as unknown as Options
const queryClient = new QueryClient()
const load = (actId: string, abortController = new AbortController()) => route.loader({ params: { actId }, abortController, context: { queryClient } })
const headOf = (loaderData: unknown, siteUrl = 'https://transparenta.eu') => route.head({ loaderData, match: { context: { locale: 'ro', siteUrl }, search: {} } })
const robotsOf = (head: Head) => head.meta?.find((entry) => entry.name === 'robots')?.content
const canonicalOf = (head: Head) => head.links?.filter((link) => link.rel === 'canonical') ?? []

/** The loader's answer, or `'waited'` when it is still waiting after `ms` (a late render must not wait for anything). */
const settledWithin = (pending: Promise<unknown>, ms = 500) =>
  Promise.race([pending.catch((error: unknown) => ({ rejected: error })), new Promise((resolve) => setTimeout(() => resolve('waited'), ms))])

/** A server render under the SSR deadline (the act page's 4 s default, on the test's clock). */
function serverRender() {
  ssr.server = true
  ssr.clock = 0
  ssr.deadline = { deadlineMs: 4000, startedAt: 0, now: () => ssr.clock }
}
/** The act read is still running when the clock reaches the limit. */
function readStillRunningAtTheLimit() {
  fetchLegalActDetail.mockImplementationOnce(() => {
    ssr.clock = 4000
    return new Promise(() => undefined)
  })
}

const OPEN_READ = { indexing: 'OPEN', indexingReason: 'OPEN', subject: 'privind Codul penal' }
/** A person-marked act (legislation-plan.md §12): closed to indexing, its subject never served. */
const PERSON_MARKED_READ = { indexing: 'CLOSED', indexingReason: 'PERSON_MARKER', subject: 'privind pe Ion Popescu' }

beforeEach(() => {
  queryClient.clear()
  // The act page's limit is the code's default unless a test sets it: never the runner's environment.
  vi.stubEnv('LEGAL_ACT_SSR_DEADLINE_MS', '')
  ssr.server = false
  ssr.clock = 0
  ssr.deadline = undefined
  request.setResponseStatus.mockReset()
  log.warn.mockReset()
  fetchLegalActDetail.mockReset()
  fetchLegalActAccess.mockReset()
  fetchLegalActAccess.mockResolvedValue(null)
})

afterEach(() => {
  vi.unstubAllEnvs()
})

/** Contract C1 on the act page (legislation-plan.md §4.1): 404 only on a definite miss, never on a failed read. */
describe('the act route status', () => {
  it('answers 404 before any read for an id that is no act id', () => {
    for (const actId of ['abc', '0', '10000000001', '9'.repeat(20)]) {
      expect(() => route.beforeLoad({ params: { actId }, location: { search: {}, hash: '' } })).toThrow()
      try {
        route.beforeLoad({ params: { actId }, location: { search: {}, hash: '' } })
      } catch (error) {
        expect(error).toBe(NOT_FOUND)
      }
    }
    expect(() => route.beforeLoad({ params: { actId: '6753' }, location: { search: {}, hash: '' } })).not.toThrow()
  })

  it('moves a zero-padded id to its spelling, 301, keeping the search', () => {
    let thrown: unknown
    try {
      route.beforeLoad({ params: { actId: '0103524' }, location: { search: { doc: 'x' }, hash: '' } })
    } catch (error) {
      thrown = error
    }
    expect(thrown).toMatchObject({ redirect: { to: '/legislation/acts/$actId', params: { actId: '103524' }, search: { doc: 'x' }, statusCode: 301 } })
  })

  it('answers 404 when the API says the act does not exist', async () => {
    fetchLegalActDetail.mockResolvedValueOnce(null)
    await expect(load('999999999')).rejects.toBe(NOT_FOUND)
  })

  it('keeps a failed read an error, never a 404', async () => {
    const failure = new Error('API down')
    fetchLegalActDetail.mockRejectedValueOnce(failure)
    await expect(load('6753')).rejects.toBe(failure)
  })

  it('carries the act and its access signal for the head', async () => {
    fetchLegalActDetail.mockResolvedValueOnce(legalActDetailFixture)
    fetchLegalActAccess.mockResolvedValueOnce({ indexing: 'OPEN', indexingReason: 'OPEN', subject: 'privind Codul penal' })
    await expect(load('103524')).resolves.toEqual({
      act: legalActDetailFixture,
      seo: buildLegalActSeoSnapshot(legalActDetailFixture, { indexable: true, open: true, subject: 'privind Codul penal' }),
      quotable: true,
      today: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) as unknown,
    })
  })

  it('closes the act to indexing, and still renders it, when its signal cannot be read', async () => {
    fetchLegalActDetail.mockResolvedValueOnce(legalActDetailFixture)
    fetchLegalActAccess.mockResolvedValueOnce(null)
    const data = (await load('103524')) as { readonly seo: { readonly indexable: boolean; readonly subject: string | null } }
    expect(data.seo).toMatchObject({ indexable: false, subject: null })
  })

  it('writes no head of its own without an act', () => {
    expect(route.head({ match: { context: { locale: 'ro' }, search: {} } })).toEqual({})
  })

  it.each([
    ['open', { indexing: 'OPEN', indexingReason: 'OPEN', subject: null }, true],
    ['closed by its category, and still indexed', { indexing: 'CLOSED', indexingReason: 'COURT', subject: null }, false],
    ['of two answers that disagree', { indexing: 'OPEN', indexingReason: 'COURT', subject: null }, false],
    ['without a signal', null, false],
  ])('tells the page whether the act may be quoted, by its signal: %s', async (_case, read, quotable) => {
    fetchLegalActDetail.mockResolvedValueOnce(legalActDetailFixture)
    fetchLegalActAccess.mockResolvedValueOnce(read)
    expect(await load('103524')).toMatchObject({ quotable })
  })

  it('notes the word in the browser only: a server render is one of many readers’', async () => {
    fetchLegalActDetail.mockResolvedValue(legalActDetailFixture)
    fetchLegalActAccess.mockResolvedValue({ indexing: 'CLOSED', indexingReason: 'COURT', subject: null })
    serverRender()
    await load('103525')
    expect(queryClient.getQueryCache().getAll()).toEqual([])
    ssr.server = false
    await load('103525')
    expect(queryClient.getQueryData(['legal', 'act-quoting', '103525'])).toBe(false)
  })

  it.each([
    ['one of them', '66150', 'Legea nr. 227/2015', { indexing: 'CLOSED', indexingReason: 'UNPLACED', subject: null }, true],
    ['one of them, person-marked', '66150', 'Legea nr. 227/2015', PERSON_MARKED_READ, false],
    ['one of them, without a signal', '66150', 'Legea nr. 227/2015', null, false],
    ['one of them, of two answers that disagree', '66150', 'Legea nr. 227/2015', { indexing: 'OPEN', indexingReason: 'UNPLACED', subject: null }, false],
    ['one of them, for a reason not known here', '66150', 'Legea nr. 227/2015', { indexing: 'CLOSED', indexingReason: 'SOMETHING_NEW', subject: null }, false],
    ['its number under another citation', '66150', 'Legea nr. 228/2015', { indexing: 'CLOSED', indexingReason: 'UNPLACED', subject: null }, false],
    ['its citation under another number', '66151', 'Legea nr. 227/2015', { indexing: 'CLOSED', indexingReason: 'UNPLACED', subject: null }, false],
  ])('offers to quote the codes and basic laws of the hub too: %s', async (_case, actId, displayCitation, read, quotable) => {
    fetchLegalActDetail.mockResolvedValueOnce({ ...legalActDetailFixture, actId, displayCitation })
    fetchLegalActAccess.mockResolvedValueOnce(read)
    expect(await load(actId)).toMatchObject({ quotable })
  })

  it('carries the day in Bucharest, which is ahead of the server’s own at the turn of the year', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-31T22:30:00Z') })
    try {
      fetchLegalActDetail.mockResolvedValueOnce(legalActDetailFixture)
      expect(await load('103524')).toMatchObject({ today: '2027-01-01' })
    } finally {
      vi.useRealTimers()
    }
  })

  it('answers 404 without waiting for the access read (review round 1)', async () => {
    fetchLegalActDetail.mockResolvedValueOnce(null)
    fetchLegalActAccess.mockReturnValueOnce(new Promise(() => undefined))
    const outcome = await Promise.race([load('999999999').catch((error: unknown) => error), new Promise((resolve) => setTimeout(() => resolve('waited'), 500))])
    expect(outcome).toBe(NOT_FOUND)
  })

  it('renders the act with a closed head when the access read stalls past its deadline (review round 1)', async () => {
    fetchLegalActDetail.mockResolvedValueOnce(legalActDetailFixture)
    fetchLegalActAccess.mockReturnValueOnce(new Promise(() => undefined))
    const data = (await load('103524')) as { readonly act: unknown; readonly seo: { readonly indexable: boolean } }
    expect(data.act).toBe(legalActDetailFixture)
    expect(data.seo.indexable).toBe(false)
  }, 8000)
})

/**
 * The server's wait for the act (docs/superpowers/specs/2026-12-08-legislation-act-ssr-deadline-design.md): the act
 * read is settled within the SSR deadline on a server render only. The design's table, row by row.
 */
describe('the act route under the SSR deadline', () => {
  it('in time: renders the act as today, 200, with its head', async () => {
    serverRender()
    fetchLegalActDetail.mockResolvedValueOnce(legalActDetailFixture)
    fetchLegalActAccess.mockResolvedValueOnce(OPEN_READ)
    await expect(load('103524')).resolves.toEqual({
      act: legalActDetailFixture,
      seo: buildLegalActSeoSnapshot(legalActDetailFixture, { indexable: true, open: true, subject: 'privind Codul penal' }),
      quotable: true,
      today: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) as unknown,
    })
    expect(request.setResponseStatus).not.toHaveBeenCalled()
    expect(log.warn).not.toHaveBeenCalled()
  })

  it('missing: answers 404 as today, never the degraded shell', async () => {
    serverRender()
    fetchLegalActDetail.mockResolvedValueOnce(null)
    await expect(load('999999999')).rejects.toBe(NOT_FOUND)
    expect(request.setResponseStatus).not.toHaveBeenCalled()
  })

  it('failed: keeps a failed read an error as today, never a 404 or the degraded shell', async () => {
    serverRender()
    const failure = new Error('API down')
    fetchLegalActDetail.mockRejectedValueOnce(failure)
    await expect(load('6753')).rejects.toBe(failure)
    expect(request.setResponseStatus).not.toHaveBeenCalled()
  })

  it('late: serves the shell as a 503 with no act and no seo, the read left running, the act id logged', async () => {
    serverRender()
    readStillRunningAtTheLimit()
    const abortController = new AbortController()
    const data = await settledWithin(load('103524', abortController))
    // (e) no act; (d) nothing that names the act.
    expect(data).toEqual({ ssrStatus: 'timed-out' })
    expect(request.setResponseStatus).toHaveBeenCalledExactlyOnceWith(503)
    // The read is not aborted: it keeps running (and is observed) past the response.
    expect(abortController.signal.aborted).toBe(false)
    expect(log.warn).toHaveBeenCalledTimes(1)
    expect(log.warn.mock.calls[0]?.[1]).toEqual({ actId: '103524' })
  })

  it('late: does not wait for the act access read', async () => {
    serverRender()
    readStillRunningAtTheLimit()
    fetchLegalActAccess.mockReturnValueOnce(new Promise(() => undefined))
    expect(await settledWithin(load('103524'), 300)).toMatchObject({ ssrStatus: 'timed-out' })
  })

  it('(a) late: headers say no-store to the browser and the CDN, and Retry-After', async () => {
    serverRender()
    readStillRunningAtTheLimit()
    const data = await settledWithin(load('103524'))
    expect(route.headers({ loaderData: data })).toEqual({ 'Cache-Control': 'no-store', 'CDN-Cache-Control': 'no-store', 'Retry-After': '5' })
  })

  it('(a) in time: headers stay the public page cache headers, with no Retry-After', () => {
    const data = { act: legalActDetailFixture, seo: buildLegalActSeoSnapshot(legalActDetailFixture, { indexable: true, open: false, subject: null }) }
    const headers = route.headers({ loaderData: data })
    expect(headers).toEqual(createPublicPageCacheHeaders({ sharedMaxAgeSeconds: 600, staleWhileRevalidateSeconds: 3600 }))
    expect(headers).not.toHaveProperty('Retry-After')
    expect(route.headers({})).not.toHaveProperty('Retry-After')
  })

  it('(b) late: the head is the root’s: no robots meta, no canonical, no JSON-LD', async () => {
    serverRender()
    readStillRunningAtTheLimit()
    const data = await settledWithin(load('103524'))
    expect(data).toMatchObject({ ssrStatus: 'timed-out' })
    const head = headOf(data)
    expect(head).toEqual({})
    expect(robotsOf(head)).toBeUndefined()
    expect(canonicalOf(head)).toEqual([])
  })

  it('(d) late, a person-marked act: the loader data names nothing of it', async () => {
    serverRender()
    readStillRunningAtTheLimit()
    fetchLegalActAccess.mockResolvedValueOnce(PERSON_MARKED_READ)
    const data = await settledWithin(load('103524'))
    expect(data).toMatchObject({ ssrStatus: 'timed-out' })
    const text = JSON.stringify(data)
    expect(text).not.toContain(legalActDetailFixture.displayCitation)
    expect(text).not.toContain('Ion Popescu')
    expect(data).not.toHaveProperty('act')
    expect(data).not.toHaveProperty('seo')
  })

  it('browser: waits for the act as today, past any deadline (so the re-run never comes back late)', async () => {
    ssr.server = false
    ssr.deadline = { deadlineMs: 4000, startedAt: 0, now: () => ssr.clock }
    fetchLegalActDetail.mockImplementationOnce(() => {
      ssr.clock = 5000
      return new Promise((resolve) => setTimeout(() => resolve(legalActDetailFixture), 50))
    })
    const data = (await load('103524')) as { readonly act?: unknown; readonly ssrStatus?: string }
    expect(data.act).toBe(legalActDetailFixture)
    expect(data.ssrStatus).toBeUndefined()
    expect(request.setResponseStatus).not.toHaveBeenCalled()
  })

  it('(c) the browser re-run names the same canonical, on the site’s address, as an in-time server render', async () => {
    const dev = 'https://dev.transparenta.eu'
    serverRender()
    fetchLegalActDetail.mockResolvedValueOnce(legalActDetailFixture)
    fetchLegalActAccess.mockResolvedValueOnce(OPEN_READ)
    const inTime = canonicalOf(headOf(await load('103524'), dev))

    serverRender()
    readStillRunningAtTheLimit()
    expect(await settledWithin(load('103524'))).toEqual({ ssrStatus: 'timed-out' })

    ssr.server = false
    fetchLegalActDetail.mockResolvedValueOnce(legalActDetailFixture)
    fetchLegalActAccess.mockResolvedValueOnce(OPEN_READ)
    const rerun = canonicalOf(headOf(await load('103524'), dev))
    expect(inTime).toEqual([{ rel: 'canonical', href: 'https://dev.transparenta.eu/legislation/acts/103524' }])
    expect(rerun).toEqual(inTime)
  })

  it('(d) the browser re-run restores a person-marked act’s noindex,follow, with no canonical and no subject', async () => {
    ssr.server = false
    fetchLegalActDetail.mockResolvedValueOnce(legalActDetailFixture)
    fetchLegalActAccess.mockResolvedValueOnce(PERSON_MARKED_READ)
    const head = headOf(await load('103524'))
    expect(robotsOf(head)).toBe('noindex,follow')
    expect(canonicalOf(head)).toEqual([])
    expect(JSON.stringify(head)).not.toContain('Ion Popescu')
  })
})

/** The access signal answers after `ms` (the largest acts' signal takes 1.4–2.0 s on the API, 9 Dec 2026). */
const accessAnswersAfter = (ms: number, read: unknown) => new Promise((resolve) => setTimeout(() => resolve(read), ms))

/**
 * The act's access signal on a server render waits as long as the act may (client-seo-ssr, 9 Dec 2026): its cutoff is
 * the act page's limit (`LEGAL_ACT_SSR_DEADLINE_MS`, else 4 s), not a second, shorter literal. A signal that misses it
 * still closes the page to indexing.
 */
describe('the act access read on a server render', () => {
  it('opens the act to indexing, with its self-canonical, when the signal answers at 3 s under the 4 s limit', async () => {
    vi.stubEnv('LEGAL_ACT_SSR_DEADLINE_MS', '')
    serverRender()
    fetchLegalActDetail.mockResolvedValueOnce(legalActDetailFixture)
    fetchLegalActAccess.mockReturnValueOnce(accessAnswersAfter(3000, OPEN_READ))
    const data = (await load('103524')) as { readonly seo: { readonly indexable: boolean; readonly subject: string | null } }
    expect(data.seo).toMatchObject({ indexable: true, subject: 'privind Codul penal' })
    const head = headOf(data)
    expect(robotsOf(head)).toBe('index,follow')
    expect(canonicalOf(head)).toEqual([{ rel: 'canonical', href: 'https://transparenta.eu/legislation/acts/103524' }])
  }, 10_000)

  it('closes the act to indexing when the signal answers past the resolved limit', async () => {
    vi.stubEnv('LEGAL_ACT_SSR_DEADLINE_MS', '300')
    serverRender()
    fetchLegalActDetail.mockResolvedValueOnce(legalActDetailFixture)
    fetchLegalActAccess.mockReturnValueOnce(accessAnswersAfter(800, OPEN_READ))
    const head = headOf(await load('103524'))
    expect(robotsOf(head)).toBe('noindex,follow')
    expect(canonicalOf(head)).toEqual([])
  }, 10_000)

  it('with the act limit off (0): waits for the act past any limit, and still cuts the signal at 4 s (a signal at 3 s opens)', async () => {
    vi.stubEnv('LEGAL_ACT_SSR_DEADLINE_MS', '0')
    serverRender()
    // The act read runs past the 4 s on the test's clock: with no limit it is waited for, never the 503 shell.
    fetchLegalActDetail.mockImplementationOnce(() => {
      ssr.clock = 5000
      return new Promise((resolve) => setTimeout(() => resolve(legalActDetailFixture), 50))
    })
    fetchLegalActAccess.mockReturnValueOnce(accessAnswersAfter(3000, OPEN_READ))
    const data = (await load('103524')) as { readonly act?: unknown; readonly ssrStatus?: string; readonly seo: { readonly indexable: boolean } }
    expect(data.ssrStatus).toBeUndefined()
    expect(data.act).toBe(legalActDetailFixture)
    expect(request.setResponseStatus).not.toHaveBeenCalled()
    expect(data.seo.indexable).toBe(true)
    expect(robotsOf(headOf(data))).toBe('index,follow')
  }, 10_000)

  it('reads an invalid limit once per render: one warning, for both reads', async () => {
    vi.stubEnv('LEGAL_ACT_SSR_DEADLINE_MS', 'abc')
    serverRender()
    fetchLegalActDetail.mockResolvedValueOnce(legalActDetailFixture)
    fetchLegalActAccess.mockResolvedValueOnce(OPEN_READ)
    const data = (await load('103524')) as { readonly seo: { readonly indexable: boolean } }
    expect(data.seo.indexable).toBe(true)
    expect(log.warn).toHaveBeenCalledTimes(1)
    expect(log.warn.mock.calls[0]?.[1]).toMatchObject({ variable: 'LEGAL_ACT_SSR_DEADLINE_MS', value: 'abc' })
  })
})
