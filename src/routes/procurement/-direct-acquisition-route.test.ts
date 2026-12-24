import { beforeEach, describe, expect, it, vi } from 'vitest'
import { directPurchase, dpContext } from '@/features/procurement/lib/direct-purchase.fixture'
import { procurementDirectPurchaseKeys } from '@/features/procurement/lib/direct-purchase-keys'
import { clearedPurchase, clearedRender, CLOSED_RENDERS } from '@/features/procurement/lib/purchase-search-eligibility.fixture'
// The publication a server render was read under (D6): known unless a test says otherwise.
vi.mock('@/features/procurement/api/procurement-da-release-status', () => ({ seededUnder: async (read: () => Promise<object>) => ({ ...(await read()), disclosure: 'v1' }) }))

const routeStub = vi.fn((options: Record<string, unknown>) => options)
const notFoundError = new Error('not-found')
vi.mock('@tanstack/react-router', () => ({
  createFileRoute: () => routeStub,
  notFound: () => notFoundError,
  redirect: (options: unknown) => ({ redirect: options }),
}))

const readForSsr = vi.fn()
const resolveForSsr = vi.fn()
vi.mock('@/features/procurement/api/procurement-direct-purchase-ssr', () => ({
  readProcurementDirectPurchaseForSsr: (...args: unknown[]) => readForSsr(...args),
  resolveLegacyLinkForSsr: (...args: unknown[]) => resolveForSsr(...args),
}))
// The request: a loader marks a page it could not read as a 503 (`markRecordUnread`), and names the address it was asked at.
const setResponseStatus = vi.hoisted(() => vi.fn())
vi.mock('@tanstack/react-start/server', () => ({ setResponseStatus }))
const readRequestOrigin = vi.fn<() => Promise<string | undefined>>()
vi.mock('@/lib/ssr/page-response', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/ssr/page-response')>()), readRequestOrigin: () => readRequestOrigin() }))
vi.mock('@/lib/utils', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/utils')>()), getUserLocale: () => 'ro' }))
// The head speaks the request's language through a translator; the real one needs the app's i18n set up.
// A description is the message as interpolated (the test setup's `msg` is the message itself), so a name it carries shows;
// the title's own words translate, so a page in English is named in English.
vi.mock('@/lib/i18n', () => ({
  translatorFor: (locale: string) => ({
    // The test setup's `msg` is the message itself.
    _: (message: unknown) => (message === 'Achiziții publice' ? (locale === 'en' ? 'Public procurement' : 'Achiziții publice') : String(message)),
  }),
}))

// The switch, on unless a test says otherwise: which pages it opens is the rule's own (`purchase-search-eligibility.ts`, not mocked).
const search = vi.hoisted(() => ({ open: true }))
vi.mock('@/features/procurement/lib/purchase-records-search', () => ({
  get PURCHASE_RECORDS_IN_SEARCH() {
    return search.open
  },
}))

const { Route } = await import('./direct-acquisitions/$id')

type Input = { readonly context: { readonly queryClient: QueryClientStub; readonly locale?: 'ro' | 'en' }; readonly params: { readonly id: string } }
interface QueryClientStub {
  readonly prefetchQuery: ReturnType<typeof vi.fn>
  readonly getQueryData: ReturnType<typeof vi.fn>
}
const route = Route as unknown as {
  readonly loader: (input: Input) => Promise<Record<string, unknown>>
  readonly headers: (input: { readonly loaderData?: object }) => Record<string, string>
  readonly head: (input: {
    readonly params: { readonly id: string }
    readonly loaderData?: object
    readonly match: { readonly context: { readonly locale: string; readonly queryClient: QueryClientStub } }
  }) => { readonly meta: readonly Record<string, string>[]; readonly links?: readonly Record<string, string>[] }
}

function queryClient(): QueryClientStub {
  return { prefetchQuery: vi.fn(() => new Promise(() => undefined)), getQueryData: vi.fn(() => undefined) }
}

/** Runs `body` with `globalThis.window` removed: the real loader-blocking sniff then says „server". */
async function asServerRender<T>(body: () => Promise<T>): Promise<T> {
  const realWindow = globalThis.window
  Reflect.deleteProperty(globalThis, 'window')
  try {
    return await body()
  } finally {
    Object.defineProperty(globalThis, 'window', { value: realWindow, configurable: true, writable: true })
  }
}

beforeEach(() => {
  search.open = true
  readForSsr.mockReset()
  resolveForSsr.mockReset().mockResolvedValue({ kind: 'legacy' })
  readRequestOrigin.mockReset().mockResolvedValue(undefined)
})

describe('/procurement/direct-acquisitions/$id', () => {
  it('reads the purchase and its context while server-rendering', async () => {
    const read = { id: '10120196', purchase: directPurchase(), context: dpContext() }
    readForSsr.mockResolvedValue(read)
    const data = await asServerRender(() => route.loader({ context: { queryClient: queryClient() }, params: { id: '10120196' } }))
    expect(data).toEqual({ ...read, disclosure: 'v1' })
    expect(readForSsr).toHaveBeenCalledWith('10120196')
  })

  it('redirects a legacy link to the release’s purchase on the server, with a 302', async () => {
    const id = 'a'.repeat(64)
    resolveForSsr.mockResolvedValue({ kind: 'release', id })
    await expect(asServerRender(() => route.loader({ context: { queryClient: queryClient() }, params: { id: '10120196' } }))).rejects.toEqual({
      redirect: { to: '/procurement/direct-acquisitions/$id', params: { id }, replace: true, statusCode: 302 },
    })
    expect(readForSsr).not.toHaveBeenCalled()
  })

  it('keeps the address’s language on that redirect: English named, Romanian bare, and no purchase read for either', async () => {
    const id = 'a'.repeat(64)
    resolveForSsr.mockResolvedValue({ kind: 'release', id })
    const redirected = (locale: 'ro' | 'en') => asServerRender(() => route.loader({ context: { queryClient: queryClient(), locale }, params: { id: '10120196' } }))
    const to = { to: '/procurement/direct-acquisitions/$id', params: { id }, replace: true, statusCode: 302 }
    await expect(redirected('en')).rejects.toEqual({ redirect: { ...to, search: { lang: 'en' } } })
    await expect(redirected('ro')).rejects.toEqual({ redirect: to })
    expect(readForSsr).not.toHaveBeenCalled()
  })

  it('a link it could not resolve serves nothing the next read could contradict: no read, a 503 that says only „noindex", the switch on or not', async () => {
    resolveForSsr.mockResolvedValue({ kind: 'failed' })
    readRequestOrigin.mockResolvedValue('https://transparenta.eu')
    const data = await asServerRender(() => route.loader({ context: { queryClient: queryClient() }, params: { id: '10120196' } }))
    expect(data).toEqual({ id: '10120196', siteUrl: 'https://transparenta.eu', recordUnread: true })
    expect(setResponseStatus).toHaveBeenCalledExactlyOnceWith(503)
    for (const open of [true, false]) {
      search.open = open
      expect(route.head({ params: { id: '10120196' }, loaderData: data, match: { context: { locale: 'ro', queryClient: queryClient() } } })).toEqual({ meta: [{ name: 'robots', content: 'noindex,follow' }] })
      expect(route.headers({ loaderData: data })).toMatchObject({ 'X-Robots-Tag': 'noindex, follow', 'Cache-Control': 'no-store', 'CDN-Cache-Control': 'no-store' })
    }
    expect(readForSsr).not.toHaveBeenCalled()
  })

  it('never names a supplier in the head — a withheld one least of all, even one left on the record', () => {
    const headOf = (loaderData: object) => route.head({ params: { id: 'x' }, loaderData, match: { context: { locale: 'ro', queryClient: queryClient() } } })
    // A distinctive name on the withheld party: the head must not carry it from any field.
    const purchase = { ...directPurchase(), supplier: { cui: null, name: 'ION POPESCU-FORBIDDEN', identity: null, hasBudget: false, withheld: 'natural-person' as const } }
    expect(JSON.stringify(headOf({ purchase }))).not.toMatch(/FORBIDDEN|Floraria/u)
    // The head never names a supplier, a company on an open page included: it outlives the body.
    const open = headOf(clearedRender())
    expect(JSON.stringify(open)).not.toMatch(/Floraria/iu)
    expect(open.meta.find((entry) => entry.name === 'description')?.content).toContain('achiziția directă a instituției')
  })

  it('answers a record SEAP does not have with a 404 on the server', async () => {
    readForSsr.mockResolvedValue({ id: 'missing', purchase: null })
    await expect(asServerRender(() => route.loader({ context: { queryClient: queryClient() }, params: { id: 'missing' } }))).rejects.toBe(notFoundError)
  })

  it('never holds a client-side navigation: it starts the page’s read and returns', async () => {
    const client = queryClient()
    await expect(route.loader({ context: { queryClient: client }, params: { id: '10120196' } })).resolves.toEqual({ id: '10120196' })
    expect(readForSsr).not.toHaveBeenCalled()
    expect(client.prefetchQuery.mock.calls[0]?.[0].queryKey).toEqual(procurementDirectPurchaseKeys.purchase('10120196'))
  })

  it('keeps no render in a shared cache: a whole one private, a failed one no-store (CACHE-002)', () => {
    vi.stubEnv('DEV', false)
    try {
      const whole = route.headers({ loaderData: { id: '1', purchase: directPurchase(), context: dpContext(), disclosure: 'v1' } })
      // D6: a render whose publication is unknown is kept nowhere.
      expect(route.headers({ loaderData: { id: '1', purchase: directPurchase(), context: dpContext(), disclosure: null } })['CDN-Cache-Control']).toBe('no-store')
      expect(whole).toMatchObject({ 'Cache-Control': 'private, no-store', 'CDN-Cache-Control': 'no-store' })
      for (const loaderData of [
        { id: '1' },
        { id: '1', purchase: { ...directPurchase(), partial: true }, context: dpContext() },
        { id: '1', purchase: directPurchase() },
        { id: '1', purchase: directPurchase(), context: dpContext({ partial: true }) },
      ]) {
        expect(route.headers({ loaderData })['CDN-Cache-Control']).toBe('no-store')
      }
      // With no context to read (no CUI for a side, no date, before 2019) the server says so — `null` — and the purchase alone is whole.
      const noContext = { ...directPurchase(), authority: { ...directPurchase().authority, cui: null } }
      expect(route.headers({ loaderData: { id: '1', purchase: noContext, context: null, disclosure: 'v1' } })).toMatchObject({ 'Cache-Control': 'private, no-store', 'CDN-Cache-Control': 'no-store' })
    } finally {
      vi.unstubAllEnvs()
    }
  })

  it('names an open page by what was bought and who bought it', () => {
    const loaderData = clearedRender()
    const head = route.head({ params: { id: loaderData.id }, loaderData, match: { context: { locale: 'ro', queryClient: queryClient() } } })
    const meta = Object.fromEntries(head.meta.map((entry) => [entry.name ?? entry.property ?? 'title', entry.content ?? entry.title]))
    expect(meta.title).toBe('Aranjamente florale pentru eveniment — Banca Nationala a Romaniei — Achiziții publice — Transparenta.eu')
    // D6: never the supplier, even a company — the head outlives the body and is shared beyond the page.
    expect(meta.description).toBe('Aranjamente florale pentru eveniment: achiziția directă a instituției Banca Nationala a Romaniei, din SEAP — ce s-a cumpărat, de la cine, cu cât și cum s-a făcut.')
    expect(meta['og:url']).toBe(`https://transparenta.eu/procurement/direct-acquisitions/${loaderData.id}`)
  })

  describe('open to search, page by page', () => {
    const answer = (loaderData: object | undefined, locale: 'ro' | 'en') => ({
      head: route.head({ params: { id: clearedPurchase().id }, loaderData, match: { context: { locale, queryClient: queryClient() } } }),
      headers: route.headers({ loaderData }),
    })

    it.each(['ro', 'en'] as const)('opens a page the API clears, %s: no crawler rule in the head or in the headers', (locale) => {
      const { head, headers } = answer(clearedRender(), locale)
      expect(head.meta.some((entry) => entry.name === 'robots')).toBe(false)
      expect(head.links?.[0]?.rel).toBe('canonical')
      expect(headers).not.toHaveProperty('X-Robots-Tag')
      // Open to search is not open to caches: the page still shows a supplier (CACHE-002).
      expect(headers['CDN-Cache-Control']).toBe('no-store')
    })

    it.each(Object.entries(CLOSED_RENDERS))('closes %s, in the head and in the headers alike', (_name, loaderData) => {
      for (const locale of ['ro', 'en'] as const) {
        const { head, headers } = answer(loaderData, locale)
        expect(head.meta.filter((entry) => entry.name === 'robots'), locale).toEqual([{ name: 'robots', content: 'noindex,follow' }])
        expect(headers['X-Robots-Tag'], locale).toBe('noindex, follow')
        // No address of its own, and nothing of the supplier's.
        expect(head.links ?? [], locale).toEqual([])
        expect(head.meta.some((entry) => entry.property === 'og:url'), locale).toBe(false)
        expect(JSON.stringify(head), locale).not.toMatch(/Floraria|TEST-SUPPLIER/iu)
      }
    })

    it('closes an answer with no loader data: a 404, a redirect', () => {
      expect(route.headers({})).toMatchObject({ 'X-Robots-Tag': 'noindex, follow' })
    })
  })

  describe('kept out of search, the switch off', () => {
    const whole = { id: '10120196', purchase: directPurchase(), context: dpContext(), disclosure: 'v1', siteUrl: 'https://transparenta.eu' }
    const renders: Readonly<Record<string, object>> = {
      'a page the API clears': clearedRender(),
      'a whole page': whole,
      'a partial page': { ...whole, purchase: { ...directPurchase(), partial: true } },
      'a page that was not read': { id: '10120196' },
    }
    beforeEach(() => {
      search.open = false
    })

    it('says so on a 503 too, and nothing else: the site’s own head stands', () => {
      const loaderData = { id: '10120196', recordUnread: true }
      expect(route.head({ params: { id: '10120196' }, loaderData, match: { context: { locale: 'ro', queryClient: queryClient() } } })).toEqual({ meta: [{ name: 'robots', content: 'noindex,follow' }] })
      expect(route.headers({ loaderData })).toMatchObject({ 'X-Robots-Tag': 'noindex, follow', 'CDN-Cache-Control': 'no-store' })
    })

    it('is so today', async () => {
      const actual = await vi.importActual<typeof import('@/features/procurement/lib/purchase-records-search')>('@/features/procurement/lib/purchase-records-search')
      expect(actual.PURCHASE_RECORDS_IN_SEARCH).toBe(false)
    })

    it.each(Object.entries(renders).flatMap(([name, loaderData]) => (['ro', 'en'] as const).map((locale) => ({ name, loaderData, locale }))))(
      '$name, $locale: says so in the head and in the header, names no address and what kind of page it is',
      ({ loaderData, locale }) => {
        const head = route.head({ params: { id: '10120196' }, loaderData, match: { context: { locale, queryClient: queryClient() } } })
        expect(head.meta.filter((entry) => entry.name === 'robots')).toEqual([{ name: 'robots', content: 'noindex,follow' }])
        expect(head.links).toEqual([])
        expect(route.headers({ loaderData })).toMatchObject({ 'X-Robots-Tag': 'noindex, follow', 'CDN-Cache-Control': 'no-store' })
        // The reader's tab keeps the page's title; everything a preview shows names the kind of page and the buyer.
        const shown = JSON.stringify(head.meta.filter((entry) => !('title' in entry)))
        expect(shown).not.toContain('Aranjamente florale')
        expect(shown).toContain('Achiziție directă')
        expect(head.meta.some((entry) => entry.property === 'og:url' || 'script:ld+json' in entry)).toBe(false)
      },
    )
  })

  describe('its address in each language', () => {
    const whole = clearedRender()
    const path = `/procurement/direct-acquisitions/${whole.id}`
    const headOf = (loaderData: object, locale: 'ro' | 'en', client = queryClient()) =>
      route.head({ params: { id: whole.id }, loaderData, match: { context: { locale, queryClient: client } } })
    const ogUrl = (head: ReturnType<typeof headOf>) => head.meta.find((entry) => entry.property === 'og:url')?.content

    it('names itself and its translation on an open page, the same pair from both sides', () => {
      const alternates = [
        { rel: 'alternate', hrefLang: 'ro', href: `https://transparenta.eu${path}` },
        { rel: 'alternate', hrefLang: 'en', href: `https://transparenta.eu${path}?lang=en` },
        { rel: 'alternate', hrefLang: 'x-default', href: `https://transparenta.eu${path}` },
      ]
      const romanian = headOf(whole, 'ro')
      expect(romanian.links).toEqual([{ rel: 'canonical', href: `https://transparenta.eu${path}` }, ...alternates])
      expect(ogUrl(romanian)).toBe(`https://transparenta.eu${path}`)
      const english = headOf(whole, 'en')
      expect(english.links).toEqual([{ rel: 'canonical', href: `https://transparenta.eu${path}?lang=en` }, ...alternates])
      expect(ogUrl(english)).toBe(`https://transparenta.eu${path}?lang=en`)
      // A purchase before the comparable period has no list to request.
      const early = clearedRender({ published: '2018-02-01', finalized: '2018-02-03' }, { context: null })
      expect(headOf(early, 'en').links).toEqual(english.links)
      // The two addresses are all the head gains: no crawler rule, and never the supplier (D6).
      expect(english.meta.some((entry) => entry.name === 'robots')).toBe(false)
      expect(JSON.stringify([romanian, english])).not.toMatch(/Floraria/iu)
    })

    it('names none from the browser’s cache after a client-side navigation: a purchase held only there titles the tab, and opens nothing', () => {
      const client = { ...queryClient(), getQueryData: vi.fn(() => clearedPurchase()) }
      const head = headOf({ id: whole.id }, 'en', client)
      expect(head.links).toEqual([])
      expect(ogUrl(head)).toBeUndefined()
      expect(head.meta).toContainEqual({ name: 'robots', content: 'noindex,follow' })
      expect(head.meta.find((entry) => 'title' in entry)?.title).toContain('Aranjamente florale pentru eveniment')
    })

    it('carries the request’s origin from the server, so the browser writes the same addresses', async () => {
      readForSsr.mockResolvedValue({ id: '10120196', purchase: directPurchase(), context: dpContext() })
      readRequestOrigin.mockResolvedValue('https://transparenta.eu')
      const data = await asServerRender(() => route.loader({ context: { queryClient: queryClient() }, params: { id: '10120196' } }))
      expect(data.siteUrl).toBe('https://transparenta.eu')
      // An origin it could not read never fails the page.
      readRequestOrigin.mockRejectedValue(new Error('no request'))
      const without = await asServerRender(() => route.loader({ context: { queryClient: queryClient() }, params: { id: '10120196' } }))
      expect(without).toMatchObject({ id: '10120196', disclosure: 'v1' })
      expect(without.siteUrl).toBeUndefined()
    })
  })
})
