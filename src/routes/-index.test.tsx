import { describe, expect, it, vi } from 'vitest'

vi.mock('@tanstack/react-router', () => ({
  createFileRoute: () => (options: Record<string, unknown>) => ({ ...options, options }),
  createLazyFileRoute: () => (options: Record<string, unknown>) => ({ ...options, options }),
}))

const site = vi.hoisted(() => ({ url: 'https://transparenta.eu' }))
vi.mock('@/config/env', () => ({
  getSiteUrl: () => site.url,
}))

// The head's words in the language asked: a translator that tags each message with it.
vi.mock('@/lib/i18n', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/i18n')>()),
  // The test build's `msg` gives the source text itself.
  translatorFor: (locale: string) => ({ _: (descriptor: string | { readonly message?: string; readonly id?: string }) => `${locale}:${typeof descriptor === 'string' ? descriptor : (descriptor.message ?? descriptor.id)}` }),
}))

const createPublicPageCacheHeaders = vi.hoisted(() =>
  vi.fn(() => ({ 'Cache-Control': 'public, max-age=3600, s-maxage=3600, stale-while-revalidate=604800' })),
)
vi.mock('@/lib/http-cache', () => ({ createPublicPageCacheHeaders }))

vi.mock('@/features/landing/components/landing-page', () => ({
  LandingPage: () => null,
}))

const preloadCombobox = vi.hoisted(() => vi.fn())
vi.mock('@/features/landing/components/search/deferred-landing-search', () => ({ preloadCombobox }))

describe('Index route', () => {
  it('server-renders with a public cache policy', async () => {
    const { Route } = await import('./index')
    expect(Route.options.ssr).toBe(true)
    // The real helper answers `no-store` under `import.meta.env.DEV`, which is
    // what Vitest runs as, so it is mocked and the contract held here is the
    // policy the route asks it for.
    const headers = (Route.options.headers as () => Record<string, string>)()
    expect(headers['Cache-Control']).toBeDefined()
    expect(createPublicPageCacheHeaders).toHaveBeenCalledWith({
      canonicalHtml: true,
      browserMaxAgeSeconds: 3600,
      sharedMaxAgeSeconds: 3600,
      staleWhileRevalidateSeconds: 604800,
    })
  })

  it('describes the page with the landing headline, a canonical link and its markdown twin', async () => {
    const { buildHomeHead } = await import('./index')
    const head = buildHomeHead()
    const meta = new Map(
      head.meta.map((entry) => [
        'title' in entry ? 'title' : ((entry as { name?: string; property?: string }).name ?? (entry as { property?: string }).property),
        'title' in entry ? entry.title : (entry as { content: string }).content,
      ]),
    )
    expect(meta.get('title')).toBe('ro:Transparenta.eu – Date publice, pe înțeles')
    expect(meta.get('og:title')).toBe(meta.get('title'))
    expect(meta.get('description')).toBe(meta.get('og:description'))
    expect(meta.get('og:locale')).toBe('ro_RO')
    expect(meta.get('robots')).toBe('index,follow')
    expect(head.links).toEqual([
      { rel: 'canonical', href: 'https://transparenta.eu' },
      { rel: 'alternate', hrefLang: 'ro', href: 'https://transparenta.eu' },
      { rel: 'alternate', hrefLang: 'en', href: 'https://transparenta.eu/?lang=en' },
      { rel: 'alternate', hrefLang: 'x-default', href: 'https://transparenta.eu' },
      { rel: 'alternate', type: 'text/markdown', href: 'https://transparenta.eu/index.md' },
    ])
  })

  it('is written in English for the English address, under its own canonical and markdown twin (language review, #4)', async () => {
    const { buildHomeHead } = await import('./index')
    const head = buildHomeHead({ locale: 'en' })
    const meta = new Map(head.meta.map((entry) => ['title' in entry ? 'title' : ((entry as { name?: string; property?: string }).name ?? (entry as { property?: string }).property), 'title' in entry ? entry.title : (entry as { content: string }).content]))
    expect(meta.get('title')).toBe('en:Transparenta.eu – Date publice, pe înțeles')
    expect(meta.get('description')?.startsWith('en:')).toBe(true)
    // The picture is the site's own card, from the root route (`-share-card-heads.test.tsx`).
    expect([...meta.keys()].filter((key) => key?.includes('image'))).toEqual([])
    expect(meta.get('og:locale')).toBe('en_US')
    expect(meta.get('og:url')).toBe('https://transparenta.eu/?lang=en')
    expect(head.links).toContainEqual({ rel: 'canonical', href: 'https://transparenta.eu/?lang=en' })
    expect(head.links).toContainEqual({ rel: 'alternate', type: 'text/markdown', href: 'https://transparenta.eu/index.md?lang=en' })
  })

  it('names the other language\'s Open Graph locale, as the shared head does (home head review, #4)', async () => {
    const { buildHomeHead } = await import('./index')
    const alternate = (head: ReturnType<typeof buildHomeHead>) => head.meta.find((entry) => 'property' in entry && entry.property === 'og:locale:alternate')
    expect(alternate(buildHomeHead())).toEqual({ property: 'og:locale:alternate', content: 'en_US' })
    expect(alternate(buildHomeHead({ locale: 'en' }))).toEqual({ property: 'og:locale:alternate', content: 'ro_RO' })
    expect(alternate(buildHomeHead({ searchTerm: 'primaria' }))).toBeUndefined()
  })

  it('writes one slash between the site and its paths, whatever the site address ends with (home head review, #1)', async () => {
    site.url = 'https://transparenta.eu/'
    try {
      const { buildHomeHead } = await import('./index')
      const links = buildHomeHead({ locale: 'en' }).links
      expect(links).toContainEqual({ rel: 'canonical', href: 'https://transparenta.eu/?lang=en' })
      expect(links).toContainEqual({ rel: 'alternate', type: 'text/markdown', href: 'https://transparenta.eu/index.md?lang=en' })
      expect(buildHomeHead().links).toContainEqual({ rel: 'canonical', href: 'https://transparenta.eu' })
    } finally {
      site.url = 'https://transparenta.eu'
    }
  })

  it('owns both of its keys: the budget map’s and the search a link opens', async () => {
    const { Route } = await import('./index')
    const validate = Route.options.validateSearch as (search: Record<string, unknown>) => Record<string, unknown>
    expect(validate({})).toStrictEqual({ harta: undefined, q: undefined })
    expect(validate({ harta: 'venituri', q: 'primaria cluj' })).toStrictEqual({ harta: 'venituri', q: 'primaria cluj' })
    // As the router read it, so the address serialises back to itself: a CUI stays a number.
    expect(validate({ q: 2816464 })).toStrictEqual({ harta: undefined, q: 2816464 })
    expect(validate({ q: ['a', 'b'] })).toStrictEqual({ harta: undefined, q: undefined })
    expect(validate({ q: { a: 1 } })).toStrictEqual({ harta: undefined, q: undefined })
  })

  it('keeps a search link out of search results, on the same canonical page', async () => {
    const { Route } = await import('./index')
    type Head = ReturnType<typeof import('./index').buildHomeHead>
    const robots = (head: Head) => head.meta.find((entry) => 'name' in entry && entry.name === 'robots')
    const head = Route.options.head as (context: { match: { search: Record<string, unknown>; context?: { locale?: string } } }) => Head
    expect(robots(head({ match: { search: { q: 'primaria' } } }))).toEqual({ name: 'robots', content: 'noindex,follow' })
    // A search link names no language alternates: it is no page of its own.
    expect(head({ match: { search: { q: 'primaria' } } }).links).toEqual([
      { rel: 'canonical', href: 'https://transparenta.eu' },
      { rel: 'alternate', type: 'text/markdown', href: 'https://transparenta.eu/index.md' },
    ])
    expect(robots(head({ match: { search: { q: '   ' } } }))).toEqual({ name: 'robots', content: 'index,follow' })
    expect(robots(head({ match: { search: {} } }))).toEqual({ name: 'robots', content: 'index,follow' })
    // The route hands the head the request's language, the address's.
    expect(head({ match: { search: {}, context: { locale: 'en' } } }).links).toContainEqual({ rel: 'canonical', href: 'https://transparenta.eu/?lang=en' })
  })

  it('carries the early ⌘K in the landing’s head, for the moments before its code runs', async () => {
    const { Route } = await import('./index')
    const { LANDING_SEARCH_SHORTCUT_SCRIPT } = await import('@/features/landing/lib/search-shortcut-script')
    const head = Route.options.head as (context: { match: { search: Record<string, unknown>; context?: { locale?: string } } }) => { scripts?: unknown[] }
    expect(head({ match: { search: {} } }).scripts).toEqual([{ children: LANDING_SEARCH_SHORTCUT_SCRIPT }])
    expect(head({ match: { search: { q: 'primaria' } } }).scripts).toEqual([{ children: LANDING_SEARCH_SHORTCUT_SCRIPT }])
  })

  it('starts the search’s combobox as the landing’s code arrives, and only for a document on the landing', async () => {
    window.history.replaceState({}, '', '/companies')
    vi.resetModules()
    preloadCombobox.mockClear()
    // A hover on a link to the landing, from another page, preloads this code: nothing more is fetched.
    await import('./index.lazy')
    expect(preloadCombobox).not.toHaveBeenCalled()

    window.history.replaceState({}, '', '/?lang=en')
    vi.resetModules()
    await import('./index.lazy')
    expect(preloadCombobox).toHaveBeenCalledTimes(1)
    window.history.replaceState({}, '', '/')
  })

  it('renders the landing feature from the lazy route', async () => {
    const { Route } = await import('./index.lazy')
    const { LandingPage } = await import('@/features/landing/components/landing-page')
    // The route is a mock here: give it the loader's answer the page is dressed by.
    Object.assign(Route, { useLoaderData: () => ({ christmas: true }) })
    const Landing = Route.options.component as unknown as () => { readonly type: unknown; readonly props: unknown }
    const page = Landing()
    expect(page.type).toBe(LandingPage)
    expect(page.props).toEqual({ christmas: true })
  })

  it.each([
    ['2026-12-24T12:00:00+02:00', true],
    ['2027-01-08T12:00:00+02:00', false],
  ])('at %s asks for the Christmas header: %s', async (now, christmas) => {
    vi.useFakeTimers({ now: new Date(now) })
    try {
      const { Route } = await import('./index')
      expect((Route.options.loader as () => unknown)()).toEqual({ christmas })
    } finally {
      vi.useRealTimers()
    }
  })
})
