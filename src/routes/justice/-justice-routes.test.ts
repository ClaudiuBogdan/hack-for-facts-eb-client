import { beforeEach, describe, expect, it, vi } from 'vitest'
import { FIXTURE_CASE, FIXTURE_COURT, FIXTURE_YEAR, caseSheetFixture, courtSheetFixture } from '@/features/justice/fixtures/judicial-fixtures'
import { justiceKeys } from '@/features/justice/lib/justice-keys'
import { indexedLinks } from '@/test/route-head'

const routeStub = vi.fn((options: Record<string, unknown>) => options)
const notFoundError = new Error('not-found')
const redirectMock = vi.fn((options: Record<string, unknown>) => ({ kind: 'redirect', options }))
vi.mock('@tanstack/react-router', () => ({
  createFileRoute: () => routeStub,
  notFound: () => notFoundError,
  redirect: redirectMock,
}))

const readCourt = vi.fn()
const readCase = vi.fn()
const caseAbsent = vi.fn()
vi.mock('@/features/justice/api/justice-ssr', () => ({
  readCourtForSsr: (...args: unknown[]) => readCourt(...args),
  readCaseForSsr: (...args: unknown[]) => readCase(...args),
  caseSurelyAbsentForSsr: (...args: unknown[]) => caseAbsent(...args),
}))
const readAnalysis = vi.fn()
vi.mock('@/features/justice/api/justice-analysis-ssr', () => ({ readAnalysisForSsr: (...args: unknown[]) => readAnalysis(...args) }))
vi.mock('@/lib/utils', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/utils')>()), getUserLocale: () => 'ro' }))
// The head speaks the request's language through a translator; the macros already give the message as its source text.
vi.mock('@/lib/i18n', () => ({ translatorFor: () => ({ _: (descriptor: unknown) => (typeof descriptor === 'string' ? descriptor : JSON.stringify(descriptor)) }) }))

interface QueryClientStub {
  readonly prefetchQuery: ReturnType<typeof vi.fn>
  readonly getQueryData: ReturnType<typeof vi.fn>
}
type Head = { readonly meta: readonly Record<string, string>[]; readonly links: readonly Record<string, string>[] }
type Match = { readonly context: { readonly locale: string; readonly queryClient: QueryClientStub } }

function queryClient(data?: unknown): QueryClientStub {
  return { prefetchQuery: vi.fn(() => new Promise(() => undefined)), getQueryData: vi.fn(() => data) }
}

/** Runs `body` with `globalThis.window` removed: the loader-blocking sniff then says „server". */
async function asServerRender<T>(body: () => Promise<T>): Promise<T> {
  const realWindow = globalThis.window
  Reflect.deleteProperty(globalThis, 'window')
  try {
    return await body()
  } finally {
    Object.defineProperty(globalThis, 'window', { value: realWindow, configurable: true, writable: true })
  }
}

const metaOf = (head: Head) => Object.fromEntries(head.meta.map((entry) => [entry.name ?? entry.property ?? 'title', entry.content ?? entry.title]))
const match = (): Match => ({ context: { locale: 'ro', queryClient: queryClient() } })

const courtRoute = (await import('./courts/$code')).Route as unknown as {
  readonly params: { readonly parse: (params: { readonly code: string }) => { readonly code: string } }
  readonly validateSearch: (search: Record<string, unknown>) => { readonly an?: number }
  readonly loaderDeps: (input: { readonly search: { readonly an?: number } }) => { readonly year: number }
  readonly loader: (input: { readonly context: { readonly queryClient: QueryClientStub }; readonly params: { readonly code: string }; readonly deps: { readonly year: number } }) => Promise<Record<string, unknown>>
  readonly headers: (input: { readonly loaderData?: Record<string, unknown> }) => Record<string, string>
  readonly head: (input: { readonly params: { readonly code: string }; readonly loaderData?: Record<string, unknown>; readonly match: Match }) => Head
}
const caseRoute = (await import('./cases/$code/$')).Route as unknown as {
  readonly params: { readonly parse: (params: { readonly code: string; readonly _splat?: string }) => { readonly code: string; readonly _splat: string } }
  readonly loader: (input: { readonly context: { readonly queryClient: QueryClientStub }; readonly params: { readonly code: string; readonly _splat: string } }) => Promise<Record<string, unknown>>
  readonly headers: (input: { readonly loaderData?: Record<string, unknown> }) => Record<string, string>
  readonly head: (input: { readonly params: { readonly code: string; readonly _splat: string }; readonly loaderData?: Record<string, unknown>; readonly match: Match }) => Head
}

beforeEach(() => {
  readCourt.mockReset()
  readCase.mockReset()
  caseAbsent.mockReset()
  readAnalysis.mockReset()
  redirectMock.mockClear()
})

describe('/justice/courts/$code', () => {
  const court = courtSheetFixture()

  it('answers a code that cannot be a court with a 404, before any read', () => {
    expect(courtRoute.params.parse({ code: FIXTURE_COURT })).toEqual({ code: FIXTURE_COURT })
    for (const code of ['', 'Tribunalul CLUJ', '../x', 'abc']) expect(() => courtRoute.params.parse({ code })).toThrow(notFoundError)
  })

  it('describes the front door’s year unless the address asks for a year the capture holds a case in', () => {
    expect(courtRoute.loaderDeps({ search: {} }).year).toBe(FIXTURE_YEAR)
    expect(courtRoute.loaderDeps({ search: { an: 2023 } }).year).toBe(2023)
    expect(courtRoute.loaderDeps({ search: { an: 2026 } }).year).toBe(2026)
    // A partial year before the dense capture is a page of its own too (JC26-UI-01).
    expect(courtRoute.loaderDeps({ search: { an: 2015 } }).year).toBe(2015)
    expect(courtRoute.loaderDeps({ search: { an: 2007 } }).year).toBe(2007)
    // A year the capture holds no case in, or after it stopped, is no page of its own.
    expect(courtRoute.loaderDeps({ search: { an: 1957 } }).year).toBe(FIXTURE_YEAR)
    expect(courtRoute.loaderDeps({ search: { an: 2027 } }).year).toBe(FIXTURE_YEAR)
  })

  it('carries a retained year from the address to the loader, the years before 1990 too', () => {
    const yearOf = (an: unknown) => courtRoute.loaderDeps({ search: courtRoute.validateSearch({ an }) }).year
    expect(yearOf('1956')).toBe(1956)
    expect(yearOf('1989')).toBe(1989)
    expect(yearOf(2007)).toBe(2007)
    expect(yearOf('1957')).toBe(FIXTURE_YEAR)
    expect(yearOf('Ion Popescu')).toBe(FIXTURE_YEAR)
  })

  it('reads the court while server-rendering, and answers a court the API does not know with a 404', async () => {
    readCourt.mockResolvedValueOnce({ code: FIXTURE_COURT, year: FIXTURE_YEAR, court })
    const data = await asServerRender(() => courtRoute.loader({ context: { queryClient: queryClient() }, params: { code: FIXTURE_COURT }, deps: { year: FIXTURE_YEAR } }))
    expect(data.court).toBe(court)
    readCourt.mockResolvedValueOnce({ code: 'TribunalulNIMIC', year: FIXTURE_YEAR, court: null })
    await expect(asServerRender(() => courtRoute.loader({ context: { queryClient: queryClient() }, params: { code: 'TribunalulNIMIC' }, deps: { year: FIXTURE_YEAR } }))).rejects.toBe(notFoundError)
  })

  it('never holds a client-side navigation: it starts the page’s read and returns', async () => {
    const client = queryClient()
    await expect(courtRoute.loader({ context: { queryClient: client }, params: { code: FIXTURE_COURT }, deps: { year: FIXTURE_YEAR } })).resolves.toEqual({ code: FIXTURE_COURT, year: FIXTURE_YEAR })
    expect(readCourt).not.toHaveBeenCalled()
    expect(client.prefetchQuery.mock.calls[0]?.[0].queryKey).toEqual(justiceKeys.court(FIXTURE_COURT, FIXTURE_YEAR))
  })

  it('keeps no render in a shared cache: a whole one private, a failed one no-store (CACHE-002)', () => {
    vi.stubEnv('DEV', false)
    try {
      expect(courtRoute.headers({ loaderData: { court } })).toMatchObject({ 'Cache-Control': 'private, no-store', 'CDN-Cache-Control': 'no-store' })
      for (const loaderData of [{ code: FIXTURE_COURT }, { court: courtSheetFixture('failed') }]) expect(courtRoute.headers({ loaderData })['CDN-Cache-Control']).toBe('no-store')
    } finally {
      vi.unstubAllEnvs()
    }
  })

  it('names the page after the court, canonical at its own address', () => {
    const head = courtRoute.head({ params: { code: FIXTURE_COURT }, loaderData: { code: FIXTURE_COURT, year: FIXTURE_YEAR, court }, match: match() })
    const meta = metaOf(head)
    expect(meta.title).toBe('Tribunalul Sălaj — Justiție — Transparenta.eu')
    expect(meta.description).toContain('Persoanele nu sunt numite')
    expect(head.links).toEqual(indexedLinks('http://localhost:3000/justice/courts/TribunalulSALAJ'))
  })
})

describe('/justice/cases/$code/$', () => {
  const sheet = caseSheetFixture()

  it('takes the number from the rest of the path, slashes and stars kept; anything else is a 404', () => {
    expect(caseRoute.params.parse({ code: 'TribunalulBUCURESTI', _splat: '1234/3/2024*' })).toEqual({ code: 'TribunalulBUCURESTI', _splat: '1234/3/2024*' })
    for (const _splat of [undefined, '', '../../x', 'a b', '1//2']) expect(() => caseRoute.params.parse({ code: 'TribunalulBUCURESTI', _splat })).toThrow(notFoundError)
    expect(() => caseRoute.params.parse({ code: 'Tribunalul 1', _splat: '1/2/2024' })).toThrow(notFoundError)
    // The ÎCCJ renders before a read: only a number's exact shape.
    expect(caseRoute.params.parse({ code: 'InaltaCurtedeCasatiesiJustitie', _splat: '380/100/2018**/a1' })._splat).toBe('380/100/2018**/a1')
    expect(() => caseRoute.params.parse({ code: 'InaltaCurtedeCasatiesiJustitie', _splat: '1/2/Popescu' })).toThrow(notFoundError)
  })

  it('reads the case while server-rendering, and answers a number the court does not have with a 404', async () => {
    const params = { code: FIXTURE_CASE.code, _splat: FIXTURE_CASE.number }
    readCase.mockResolvedValueOnce({ code: params.code, number: params._splat, sheet })
    await expect(asServerRender(() => caseRoute.loader({ context: { queryClient: queryClient() }, params }))).resolves.toMatchObject({ sheet })
    expect(readCase).toHaveBeenCalledWith(FIXTURE_CASE.code, FIXTURE_CASE.number)
    readCase.mockResolvedValueOnce({ code: params.code, number: params._splat, sheet: null })
    await expect(asServerRender(() => caseRoute.loader({ context: { queryClient: queryClient() }, params }))).rejects.toBe(notFoundError)
  })

  it('leaves the ÎCCJ’s cases, too slow to read within a render, to the browser', async () => {
    const params = { code: 'InaltaCurtedeCasatiesiJustitie', _splat: '656/1/2025' }
    caseAbsent.mockResolvedValueOnce(false)
    await expect(asServerRender(() => caseRoute.loader({ context: { queryClient: queryClient() }, params }))).resolves.toEqual({ code: params.code, number: params._splat })
    expect(readCase).not.toHaveBeenCalled()
    expect(caseAbsent).toHaveBeenCalledWith(params.code, params._splat)
    // No sheet: the render is served once, never cached.
    vi.stubEnv('DEV', false)
    try {
      expect(caseRoute.headers({ loaderData: { code: params.code, number: params._splat } })['CDN-Cache-Control']).toBe('no-store')
    } finally {
      vi.unstubAllEnvs()
    }
  })

  it('answers an ÎCCJ number the API says it lacks with a 404, before the browser reads anything', async () => {
    const params = { code: 'InaltaCurtedeCasatiesiJustitie', _splat: '9999999/1/2025' }
    caseAbsent.mockResolvedValueOnce(true)
    await expect(asServerRender(() => caseRoute.loader({ context: { queryClient: queryClient() }, params }))).rejects.toBe(notFoundError)
    expect(readCase).not.toHaveBeenCalled()
  })

  it('never holds a client-side navigation', async () => {
    const client = queryClient()
    const params = { code: FIXTURE_CASE.code, _splat: FIXTURE_CASE.number }
    await expect(caseRoute.loader({ context: { queryClient: client }, params })).resolves.toEqual({ code: FIXTURE_CASE.code, number: FIXTURE_CASE.number })
    expect(client.prefetchQuery.mock.calls[0]?.[0].queryKey).toEqual(justiceKeys.case(FIXTURE_CASE.code, FIXTURE_CASE.number))
  })

  it('keeps no render in a shared cache: a whole one private, a failed one no-store (CACHE-002)', () => {
    vi.stubEnv('DEV', false)
    try {
      expect(caseRoute.headers({ loaderData: { sheet } })).toMatchObject({ 'Cache-Control': 'private, no-store', 'CDN-Cache-Control': 'no-store' })
      expect(caseRoute.headers({ loaderData: { sheet: caseSheetFixture('failed') } })['CDN-Cache-Control']).toBe('no-store')
    } finally {
      vi.unstubAllEnvs()
    }
  })

  it('keeps the page out of search engines, canonical at its court and number with the slashes kept', () => {
    const params = { code: FIXTURE_CASE.code, _splat: FIXTURE_CASE.number }
    const head = caseRoute.head({ params, loaderData: { code: params.code, number: params._splat, sheet }, match: match() })
    const meta = metaOf(head)
    expect(meta.robots).toBe('noindex, follow')
    expect(meta.title).toBe('Dosarul 5180/118/2021/a3 — Curtea de Apel Constanța — Justiție — Transparenta.eu')
    expect(head.links).toEqual([{ rel: 'canonical', href: 'http://localhost:3000/justice/cases/CurteadeApelCONSTANTA/5180/118/2021/a3' }])
  })
})

describe('/justitie', () => {
  it('sends the front door and every old page to /justice, permanently, with the language of the link and nothing typed', async () => {
    // An old search could hold a person's name: only `lang` may go along.
    for (const path of ['../justitie/index', '../justitie/$']) {
      const { Route } = (await import(/* @vite-ignore */ path)) as { Route: { beforeLoad: (input: { readonly search: object }) => never } }
      expect(() => Route.beforeLoad({ search: { q: 'Popescu Exemplu', caseNumber: '1/2/2020' } })).toThrow()
      expect(redirectMock).toHaveBeenLastCalledWith({ to: '/justice', search: {}, replace: true, statusCode: 301 })
      expect(() => Route.beforeLoad({ search: { lang: 'en', q: 'Popescu Exemplu' } })).toThrow()
      expect(redirectMock).toHaveBeenLastCalledWith({ to: '/justice', search: { lang: 'en' }, replace: true, statusCode: 301 })
    }
    expect(redirectMock).toHaveBeenCalledTimes(4)
  })
})

const analysisRoute = (await import('./analytics')).Route as unknown as {
  readonly validateSearch: (search: Record<string, unknown>) => Record<string, string | number>
  readonly loaderDeps: (input: { readonly search: Record<string, unknown> }) => { readonly search: Record<string, unknown> }
  readonly loader: (input: { readonly deps: { readonly search: Record<string, unknown> } }) => Promise<Record<string, unknown>>
  readonly headers: (input: { readonly loaderData?: Record<string, unknown> }) => Record<string, string>
  readonly head: (input: { readonly match: Match & { readonly search: Record<string, unknown> } }) => Head
}

describe('/justice/analytics', () => {
  const analysisMatch = (search: Record<string, unknown>) => ({ ...match(), search })

  it('keeps the page’s keys only, a value the router parsed as something else as text', () => {
    expect(analysisRoute.validateSearch({ an: 2024, materie: 'faliment', utm_source: 'x', nivel: ['tribunal'] })).toEqual({ an: 2024, materie: 'faliment', nivel: '["tribunal"]' })
  })

  it('hands the page’s keys to the server read, which takes the question they ask', () => {
    expect(analysisRoute.loaderDeps({ search: { materie: 'faliment,Popescu', an: 2025 } }).search).toEqual({ materie: 'faliment,Popescu', an: 2025 })
  })

  it('reads the answer while server-rendering, and never holds a client-side navigation', async () => {
    readAnalysis.mockResolvedValueOnce({ seed: [], complete: true })
    await asServerRender(() => analysisRoute.loader({ deps: { search: { materie: 'faliment' } } }))
    expect(readAnalysis).toHaveBeenCalledWith({ materie: 'faliment' })
    await expect(analysisRoute.loader({ deps: { search: {} } })).resolves.toEqual({ seed: [], complete: true })
    expect(readAnalysis).toHaveBeenCalledTimes(1)
  })

  it('keeps no render in a shared cache: a whole one private, a failed one no-store (CACHE-002)', () => {
    vi.stubEnv('DEV', false)
    try {
      expect(analysisRoute.headers({ loaderData: { seed: [], complete: true } })).toMatchObject({ 'Cache-Control': 'private, no-store', 'CDN-Cache-Control': 'no-store' })
      expect(analysisRoute.headers({ loaderData: { seed: [], complete: false } })['CDN-Cache-Control']).toBe('no-store')
      expect(analysisRoute.headers({})['CDN-Cache-Control']).toBe('no-store')
    } finally {
      vi.unstubAllEnvs()
    }
  })

  it('indexes the bare page at its own address; any other question is a reader’s own, followed but not indexed', () => {
    const bare = analysisRoute.head({ match: analysisMatch({}) })
    expect(metaOf(bare).title).toContain('Analize ale dosarelor')
    expect(metaOf(bare).robots).toBe('index,follow')
    expect(bare.links).toEqual(indexedLinks('http://localhost:3000/justice/analytics'))
    const asked = analysisRoute.head({ match: analysisMatch({ materie: 'faliment' }) })
    expect(metaOf(asked).robots).toBe('noindex,follow')
    expect(asked.links).toEqual([])
    expect(metaOf(asked)['og:url']).toBeUndefined()
  })
})

const echrRoute = (await import('./echr')).Route as unknown as {
  readonly validateSearch: (search: Record<string, unknown>) => Record<string, string | number>
  readonly headers: () => Record<string, string>
  readonly head: (input: { readonly match: Match & { readonly search: Record<string, unknown> } }) => Head
}

describe('/justice/echr', () => {
  const echrMatch = (search: Record<string, unknown>) => ({ ...match(), search })

  it('keeps the page’s keys only, a value the router parsed as something else as text', () => {
    expect(echrRoute.validateSearch({ an: 2018, vedere: 'hotarari', utm_source: 'x' })).toEqual({ an: 2018, vedere: 'hotarari' })
    expect(echrRoute.validateSearch({ an: ['2018'] })).toEqual({ an: '["2018"]' })
  })

  it('is private: its render follows the reader’s cookies (CACHE-002)', () => {
    vi.stubEnv('DEV', false)
    try {
      const headers = echrRoute.headers()
      expect(headers).toMatchObject({ 'Cache-Control': 'private, no-store', 'CDN-Cache-Control': 'no-store' })
      expect(headers.Vary).toBeUndefined()
    } finally {
      vi.unstubAllEnvs()
    }
  })

  it('indexes the bare page at its own address; another year or tab is followed but not indexed', () => {
    const bare = echrRoute.head({ match: echrMatch({}) })
    expect(metaOf(bare).title).toContain('Hotărârile CEDO în cauze cu România')
    expect(metaOf(bare).robots).toBe('index,follow')
    expect(bare.links).toEqual(indexedLinks('http://localhost:3000/justice/echr'))
    for (const search of [{ an: 2018 }, { vedere: 'hotarari' }]) {
      const asked = echrRoute.head({ match: echrMatch(search) })
      expect(metaOf(asked).robots).toBe('noindex,follow')
      expect(asked.links).toEqual([])
      expect(metaOf(asked)['og:url']).toBeUndefined()
    }
  })
})
