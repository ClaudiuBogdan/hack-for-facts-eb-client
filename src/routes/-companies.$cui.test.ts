import { beforeEach, describe, expect, it, vi } from 'vitest'

const routeStub = vi.fn((options: Record<string, unknown>) => options)
const notFoundError = new Error('not-found')
const notFoundMock = vi.fn(() => notFoundError)
const redirectMock = vi.fn((options: Record<string, unknown>) => ({ redirect: options }))
const fetchPrivateCompanyProfileMock = vi.fn()

vi.mock('@tanstack/react-router', () => ({
  createFileRoute: () => routeStub,
  notFound: notFoundMock,
  redirect: redirectMock,
}))

// The request's origin and the 503 mark live in a request; here they are stand-ins.
const markResponseDegraded = vi.hoisted(() => vi.fn(async () => undefined))
vi.mock('@/lib/ssr/page-response', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/ssr/page-response')>()),
  markResponseDegraded,
}))

// The head's snapshot reads the full profile model; these minimal profiles stand in for it.
vi.mock('@/features/private-companies/seo/company-seo-snapshot', () => ({
  buildCompanySeoSnapshot: (profile: { readonly legalName: string }, cui: string) => ({
    cui,
    name: profile.legalName,
    legalName: profile.legalName,
    open: true,
    legalForm: null,
    place: null,
    county: null,
    latest: null,
  }),
}))

vi.mock('@/features/private-companies/api/private-company-api', () => ({
  fetchPrivateCompanyProfile: fetchPrivateCompanyProfileMock,
  fetchCompanyPublicMoney: vi.fn(async () => null),
}))

const findEvidence = vi.fn()
vi.mock('@/features/private-companies/api/anaf-secondary', () => ({ findAnafEvidence: findEvidence }))

const PROFILE = {
  cui: '2816464',
  legalName: 'DEDEMAN SRL',
} as const

type QueryOptionsArg = { readonly queryKey: readonly unknown[] }

type LoaderInput = {
  readonly context: { readonly queryClient: unknown }
  readonly params: { readonly cui: string }
}

async function importRoute() {
  const { Route } = await import('./companies.$cui')
  return Route as unknown as {
    loader: (input: LoaderInput) => Promise<{
      readonly profile?: unknown
      readonly cui: string
      readonly ssrStatus?: string
    }>
    head: (input: {
      readonly params: { readonly cui: string }
      readonly loaderData?: unknown
    }) => { readonly meta?: ReadonlyArray<Record<string, unknown>> }
    headers: (input: { readonly loaderData?: unknown; readonly match?: unknown }) => Record<string, string>
  }
}

function createQueryClient() {
  return {
    ensureQueryData: vi.fn(
      async (_options: QueryOptionsArg): Promise<unknown> => undefined,
    ),
    prefetchQuery: vi.fn(
      async (_options: QueryOptionsArg): Promise<void> => undefined,
    ),
  }
}

/**
 * Runs `body` with `globalThis.window` removed — the idiom `-entities.$cui`
 * already uses for this branch. The real `shouldBlockLoaderForSsr` runs:
 * stubbing it would leave its environment sniff untested and let an inverted
 * guard ship green.
 */
async function asServerRender<T>(body: () => Promise<T>): Promise<T> {
  const realWindow = globalThis.window
  Reflect.deleteProperty(globalThis, 'window')
  try {
    return await body()
  } finally {
    Object.defineProperty(globalThis, 'window', {
      value: realWindow,
      configurable: true,
      writable: true,
    })
  }
}

type BeforeLoadInput = {
  readonly params: { readonly cui: string }
  readonly search: Record<string, unknown>
  readonly location: { readonly search: Record<string, unknown>; readonly hash: string }
}

async function importBeforeLoad() {
  const { Route } = await import('./companies.$cui')
  return (Route as unknown as { beforeLoad: (input: BeforeLoadInput) => void }).beforeLoad
}

describe('/companies/$cui address', () => {
  beforeEach(() => {
    vi.resetModules()
    notFoundMock.mockClear()
    redirectMock.mockClear()
  })

  it('registers its not-found page here, not in the lazy file: beforeLoad refuses before that file loads', async () => {
    const { Route } = await import('./companies.$cui')
    expect((Route as unknown as { notFoundComponent?: unknown }).notFoundComponent).toEqual(expect.any(Function))
  })

  it('moves an equivalent spelling to the digits with a 301, keeping the view', async () => {
    const beforeLoad = await importBeforeLoad()
    const search = { plati: 'contracte' }

    expect(() => beforeLoad({ params: { cui: 'RO1590082' }, search, location: { search, hash: 'bani-publici' } })).toThrow()
    expect(redirectMock).toHaveBeenCalledWith(
      expect.objectContaining({ to: '/companies/$cui', params: { cui: '1590082' }, search, hash: 'bani-publici', statusCode: 301 }),
    )
  })

  it('answers 404 before any read for a code longer than a CUI', async () => {
    const beforeLoad = await importBeforeLoad()

    expect(() => beforeLoad({ params: { cui: '1234567890123' }, search: {}, location: { search: {}, hash: '' } })).toThrow(notFoundError)
    expect(redirectMock).not.toHaveBeenCalled()
    expect(fetchPrivateCompanyProfileMock).not.toHaveBeenCalled()
  })

  it('drops an unreadable view value from the address, so it says what the page renders', async () => {
    const beforeLoad = await importBeforeLoad()

    expect(() => beforeLoad({ params: { cui: '1590082' }, search: {}, location: { search: { plati: 'x', lang: 'en' }, hash: '' } })).toThrow()
    expect(redirectMock).toHaveBeenCalledWith(expect.objectContaining({ to: '/companies/$cui', params: { cui: '1590082' }, search: { lang: 'en' } }))
  })

  it('drops the retired measure key (masura) from the address, keeping the rest and the band', async () => {
    const beforeLoad = await importBeforeLoad()

    const location = { search: { masura: 'profit', plati: 'contracte', lang: 'en' }, hash: 'bani-publici' }
    expect(() => beforeLoad({ params: { cui: '1590082' }, search: { plati: 'contracte' }, location })).toThrow()
    expect(redirectMock).toHaveBeenCalledWith(expect.objectContaining({ to: '/companies/$cui', params: { cui: '1590082' }, search: { plati: 'contracte', lang: 'en' }, hash: 'bani-publici' }))
  })

  it('lets the canonical address through', async () => {
    const beforeLoad = await importBeforeLoad()

    expect(() => beforeLoad({ params: { cui: '1590082' }, search: {}, location: { search: {}, hash: '' } })).not.toThrow()
  })
})

describe('/companies/$cui loader', () => {
  beforeEach(() => {
    vi.resetModules()
    routeStub.mockClear()
    notFoundMock.mockClear()
    fetchPrivateCompanyProfileMock.mockReset()
  })

  it('rejects an unparseable CUI on either path, before touching the cache', async () => {
    const route = await importRoute()
    const queryClient = createQueryClient()

    await expect(
      route.loader({ context: { queryClient }, params: { cui: 'not-a-cui' } }),
    ).rejects.toBe(notFoundError)
    expect(queryClient.prefetchQuery).not.toHaveBeenCalled()
    expect(fetchPrivateCompanyProfileMock).not.toHaveBeenCalled()
  })

  it('awaits the profile while server-rendering, so crawlers get a named document', async () => {
    fetchPrivateCompanyProfileMock.mockResolvedValue(PROFILE)
    const route = await importRoute()
    const queryClient = createQueryClient()

    const data = await asServerRender(() =>
      route.loader({ context: { queryClient }, params: { cui: 'RO2816464' } }),
    )

    expect(data.profile).toEqual(PROFILE)
    // Normalised once, in the loader — the page and the cache both read this.
    expect(data.cui).toBe('2816464')
    expect(queryClient.prefetchQuery).not.toHaveBeenCalled()
    // Without the public money, which took seconds for a heavy payee and sent its page out past the deadline: the
    // browser reads it after the page (owner, 11 December 2026).
    expect(fetchPrivateCompanyProfileMock).toHaveBeenCalledWith('2816464', undefined, { publicMoney: false })
  })

  it('throws notFound while server-rendering an unknown company', async () => {
    fetchPrivateCompanyProfileMock.mockResolvedValue(null)
    const route = await importRoute()
    const queryClient = createQueryClient()

    await expect(
      asServerRender(() =>
        route.loader({ context: { queryClient }, params: { cui: '2816464' } }),
      ),
    ).rejects.toBe(notFoundError)
  })

  it('never blocks a client-side navigation and never 404s there', async () => {
    // Even for a company the API will answer `null` for: on the client the
    // page's own query owns that verdict (`PrivateCompanyNotFound`), and a
    // loader `notFound()` would blank the previous page instead.
    fetchPrivateCompanyProfileMock.mockResolvedValue(null)
    const route = await importRoute()
    const queryClient = createQueryClient()
    // A prefetch that never settles: awaiting it is exactly the frozen click
    // this split removes.
    queryClient.prefetchQuery.mockImplementation(() => new Promise(() => {}))

    const data = await route.loader({
      context: { queryClient },
      params: { cui: 'RO2816464' },
    })

    expect(data).toEqual({ cui: '2816464' })
    expect(notFoundMock).not.toHaveBeenCalled()
  })

  it('prefetches under the keys the page reads, so the click starts the requests: the profile, then its public money', async () => {
    fetchPrivateCompanyProfileMock.mockResolvedValue(PROFILE)
    const route = await importRoute()
    const queryClient = createQueryClient()
    const { companyPageProfileQueryOptions, companyPublicMoneyQueryOptions, privateCompanyProfileQueryOptions } = await import(
      '@/features/private-companies/hooks/use-private-company-profile'
    )

    await route.loader({
      context: { queryClient },
      params: { cui: 'RO2816464' },
    })

    // The profile first, synchronously, without its public money; the money beside it; the procurement reads are
    // imported on demand. Never the full profile other pages read.
    const keys = queryClient.prefetchQuery.mock.calls.map((call) => call[0].queryKey)
    expect(keys.slice(0, 2)).toEqual([companyPageProfileQueryOptions('2816464').queryKey, companyPublicMoneyQueryOptions('2816464').queryKey])
    expect(keys).not.toContainEqual(privateCompanyProfileQueryOptions('2816464').queryKey)
  })

  it('starts the SEAP read beside the profile, under the key the page reads it by', async () => {
    const route = await importRoute()
    const queryClient = createQueryClient()
    const { procurementSupplierSliceQueryOptions } = await import(
      '@/features/procurement/hooks/use-procurement-data'
    )

    await route.loader({
      context: { queryClient },
      params: { cui: 'RO2816464' },
    })

    await vi.waitFor(() =>
      expect(queryClient.prefetchQuery).toHaveBeenCalledTimes(3),
    )
    expect(queryClient.prefetchQuery.mock.calls[2]?.[0].queryKey).toEqual(
      procurementSupplierSliceQueryOptions('2816464').queryKey,
    )
  })

  it('leaves the SEAP read to the page while server-rendering', async () => {
    fetchPrivateCompanyProfileMock.mockResolvedValue(PROFILE)
    const route = await importRoute()
    const queryClient = createQueryClient()

    await asServerRender(() =>
      route.loader({ context: { queryClient }, params: { cui: '2816464' } }),
    )

    expect(queryClient.prefetchQuery).not.toHaveBeenCalled()
  })

  it('adds no head without the server’s profile: a client navigation’s tab is named by the page, a 404 by its frame', async () => {
    const route = await importRoute()

    expect(route.head({ params: { cui: '2816464' }, loaderData: { cui: '2816464' } })).toEqual({})
    expect(route.head({ params: { cui: '1234567890123' }, loaderData: undefined })).toEqual({})
  })

  it('states its own AI policy unless the server rendered an open company: no search, no AI input (owner, 1 Dec 2026)', async () => {
    const route = await importRoute()
    const closedSignal = { 'Content-Signal': 'search=no, ai-input=no, ai-train=no' }

    // The same in Romanian and in English: llms.txt says that a page's own signal comes first.
    for (const locale of ['ro', 'en']) {
      const match = { context: { locale } }
      expect(route.headers({ loaderData: { cui: '2816464', seo: { open: false } }, match })).toEqual(closedSignal)
      expect(route.headers({ loaderData: { cui: '2816464', seo: { open: true } }, match })).toEqual({})
    }
    // A shell past the deadline names no company yet, and the browser may show a closed one: closed too.
    expect(route.headers({ loaderData: { cui: '2816464', ssrStatus: 'timed-out' } })).toMatchObject({ ...closedSignal, 'Retry-After': '5' })
  })

  it('serves the shell as a 503 past the SSR deadline, never as a missing company', async () => {
    vi.doMock('@/features/entities/page-core/bootstrap/entity-page-ssr-deadline', async (importOriginal) => {
      const actual = await importOriginal<typeof import('@/features/entities/page-core/bootstrap/entity-page-ssr-deadline')>()
      return { ...actual, createEntityPageSsrDeadline: () => ({ deadlineMs: 5, startedAt: Date.now(), now: Date.now }) }
    })
    fetchPrivateCompanyProfileMock.mockReturnValue(new Promise(() => undefined))
    const route = await importRoute()
    const queryClient = createQueryClient()

    const data = await asServerRender(() => route.loader({ context: { queryClient }, params: { cui: '2816464' } }))

    expect(data).toMatchObject({ cui: '2816464', ssrStatus: 'timed-out' })
    expect(data.profile).toBeUndefined()
    expect(notFoundMock).not.toHaveBeenCalled()
    expect(route.headers({ loaderData: data })).toMatchObject({ 'Cache-Control': 'no-store', 'Retry-After': '5' })
    vi.doUnmock('@/features/entities/page-core/bootstrap/entity-page-ssr-deadline')
  })

  it('serves the same shell as a 503 when the read fails, never as an error page: the browser reads the company itself', async () => {
    markResponseDegraded.mockClear()
    fetchPrivateCompanyProfileMock.mockRejectedValue(new Error('the API is away'))
    const route = await importRoute()

    const data = await asServerRender(() => route.loader({ context: { queryClient: createQueryClient() }, params: { cui: '2816464' } }))

    expect(data).toEqual({ cui: '2816464', ssrStatus: 'unavailable' })
    expect(markResponseDegraded).toHaveBeenCalledTimes(1)
    expect(notFoundMock).not.toHaveBeenCalled()
    expect(route.headers({ loaderData: data })).toMatchObject({ 'Cache-Control': 'no-store', 'Retry-After': '5', 'Content-Signal': 'search=no, ai-input=no, ai-train=no' })
    expect(route.head({ params: { cui: '2816464' }, loaderData: data })).toEqual({})
  })
})

describe('/companies/$cui ANAF document', () => {
  const params = { cui: '900000026' }
  const load = async () => {
    const route = await importRoute()
    return asServerRender(() => route.loader({ params, context: { queryClient: createQueryClient() } }))
  }

  beforeEach(async () => {
    const { isAnafSecondaryLinksEnabled } = await import('@/config/env')
    vi.mocked(isAnafSecondaryLinksEnabled).mockReturnValue(true)
    fetchPrivateCompanyProfileMock.mockResolvedValue(null)
    findEvidence.mockReset()
    return () => vi.mocked(isAnafSecondaryLinksEnabled).mockReturnValue(false)
  })

  it('does not ask on a profile or when disabled', async () => {
    fetchPrivateCompanyProfileMock.mockResolvedValueOnce(PROFILE)
    await load()
    const { isAnafSecondaryLinksEnabled } = await import('@/config/env')
    vi.mocked(isAnafSecondaryLinksEnabled).mockReturnValue(false)
    await expect(load()).rejects.toBe(notFoundError)
    expect(findEvidence).not.toHaveBeenCalled()
  })

  it('keeps the existing 404 for a code with neither profile nor evidence', async () => {
    findEvidence.mockResolvedValue(null)
    await expect(load()).rejects.toBe(notFoundError)
    expect(findEvidence).toHaveBeenCalledTimes(1)
  })

  it('returns just the evidence and a noindex head with its own title', async () => {
    const evidence = { historical: false, page: { parents: [{ parentCui: '900000018' }] } }
    findEvidence.mockResolvedValue(evidence)
    const loaderData = await load()
    expect(loaderData).toEqual({ cui: params.cui, anaf: { evidence, title: 'Cod fiscal 900000026 în listele ANAF' } })
    expect((await importRoute()).head({ params, loaderData })).toEqual({
      meta: [{ title: 'Cod fiscal 900000026 în listele ANAF' }, { name: 'robots', content: 'noindex,follow' }],
    })
  })

  it('keeps failures and timeouts distinct from missing evidence within the profile deadline', async () => {
    findEvidence.mockRejectedValueOnce(new Error('unavailable'))
    await expect(load()).resolves.toMatchObject({ anaf: { evidence: 'failed' }, ssrStatus: 'unavailable' })
    const deadline = await import('@/features/entities/page-core/bootstrap/entity-page-ssr-deadline')
    const clock = vi.spyOn(deadline, 'createEntityPageSsrDeadline').mockReturnValue({ deadlineMs: 20, startedAt: 0, now: () => 0 })
    try {
      findEvidence.mockImplementation(() => new Promise(() => undefined))
      await expect(load()).resolves.toMatchObject({ anaf: { evidence: 'failed' }, ssrStatus: 'timed-out' })
      expect(clock).toHaveBeenCalledTimes(1)
      expect(findEvidence.mock.calls[1][1].aborted).toBe(true)
    } finally {
      clock.mockRestore()
    }
  })
})
