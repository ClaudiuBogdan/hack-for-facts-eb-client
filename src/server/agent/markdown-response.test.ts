import { describe, expect, it, vi } from 'vitest'
import { CLOSED_COMPANY_CONTENT_SIGNAL } from '@/features/private-companies/seo/company-profile-access'

const renderEntityMarkdown = vi.hoisted(() => vi.fn((_input: unknown) => '# Municipiul Bucuresti\n'))
const hasEntityMarkdown = vi.hoisted(() => vi.fn((_loaderData: unknown) => true))
const loadEntityMarkdownExtras = vi.hoisted(() => vi.fn(async (_input: unknown) => ({ chapters: { status: 'unavailable' } })))
vi.mock('@/features/entities/agent/entity-markdown', () => ({ renderEntityMarkdown, hasEntityMarkdown, loadEntityMarkdownExtras }))
vi.mock('@/features/private-companies/agent/company-markdown', () => ({
  renderCompanyMarkdown: () => '# Company\n',
  hasCompanyMarkdown: (loaderData: { readonly seo?: { readonly open?: boolean } }) => loaderData.seo?.open === true,
}))
vi.mock('@/features/private-companies/agent/company-markdown-extras', () => ({ loadCompanyMarkdownExtras: async () => undefined }))
const renderLandingMarkdown = vi.hoisted(() => vi.fn((_input: unknown) => '# Transparenta.eu\n'))
vi.mock('@/features/landing/agent/landing-markdown', () => ({ renderLandingMarkdown }))

const { CONTENT_SIGNAL, hasMarkdownRenderer, htmlVariesOnAccept, markdownAlternateLink, respondWithMarkdown } = await import('./markdown-response')

function routerWith(leaf: Record<string, unknown> | null, locale = 'ro') {
  return {
    state: {
      matches: [
        { routeId: '__root__', context: { locale }, meta: [{ title: 'Generic' }] },
        ...(leaf ? [leaf] : []),
      ],
    },
    options: { context: { queryClient: {} } },
  } as never
}

const ENTITY_LEAF = {
  routeId: '/entities/$cui',
  loaderData: { entityPageBootstrap: {} },
  meta: [{ title: 'Municipiul Bucuresti — Buget 2025 — Transparenta.eu' }, { name: 'description', content: 'D.' }, { name: 'robots', content: 'index,follow' }],
  links: [{ rel: 'canonical', href: 'https://transparenta.eu/entities/4267117' }],
}

const respond = (leaf: Record<string, unknown> | null, status = 200, kind: 'accept' | 'suffix' = 'accept', method = 'GET') =>
  respondWithMarkdown({
    router: routerWith(leaf),
    request: new Request('https://transparenta.eu/entities/4267117', { method }),
    responseHeaders: new Headers({ 'cache-control': 'private, no-store' }),
    status,
    kind,
  })

describe('respondWithMarkdown', () => {
  it('answers a page with a renderer in markdown, keeping the HTML path status and cache headers', async () => {
    const response = await respond(ENTITY_LEAF)

    expect(response?.status).toBe(200)
    expect(response?.headers.get('content-type')).toBe('text/markdown; charset=utf-8')
    expect(response?.headers.get('vary')).toBe('Accept')
    expect(response?.headers.get('content-signal')).toBe(CONTENT_SIGNAL)
    expect(response?.headers.get('cache-control')).toBe('private, no-store')
    expect(response?.headers.get('cdn-cache-control')).toBe('no-store')
    expect(response?.headers.get('link')).toBe('<https://transparenta.eu/entities/4267117>; rel="canonical", </llms.txt>; rel="describedby"; type="text/plain"')
    expect(response?.headers.get('x-robots-tag')).toBeNull()
    expect(response?.headers.get('x-markdown-tokens')).toBe('5')
    expect(await response?.text()).toBe('# Municipiul Bucuresti\n')
    expect(renderEntityMarkdown).toHaveBeenLastCalledWith(expect.objectContaining({
      head: { title: 'Municipiul Bucuresti — Buget 2025 — Transparenta.eu', description: 'D.', canonical: 'https://transparenta.eu/entities/4267117', robots: 'index,follow' },
      locale: 'ro',
      search: '',
    }))
  })

  it.each([
    [{ routeId: '/' }, '# Transparenta.eu'],
    [ENTITY_LEAF, '# Municipiul Bucuresti'],
    [{ routeId: '/companies/$cui', loaderData: { seo: { open: true } } }, '# Company'],
  ] as const)('serves the advertised Markdown through $routeId', async (leaf, expected) => {
    for (const kind of ['accept', 'suffix'] as const) {
      const response = await respond(leaf, 200, kind)
      expect(response?.headers.get('content-type')).toMatch(/^text\/markdown/u)
      expect(await response?.text()).toContain(expected)
    }
  })

  it.each(['GET', 'HEAD'])('keeps a closed profile’s restrictions on a %s for its missing Markdown', async (method) => {
    const leaf = { routeId: '/companies/$cui', loaderData: { seo: { open: false } } }
    const responseHeaders = new Headers({ 'Content-Signal': CLOSED_COMPANY_CONTENT_SIGNAL, Vary: 'Origin' })
    const response = await respondWithMarkdown({
      router: routerWith(leaf),
      request: new Request('https://example.test/companies/1', { method }),
      responseHeaders,
      status: 200,
      kind: 'suffix',
    })

    expect(response?.status).toBe(404)
    expect(response?.headers.get('content-signal')).toBe('search=no, ai-input=no, ai-train=no')
    expect(response?.headers.get('vary')).toBe('Origin, Accept')
    expect(responseHeaders.get('vary')).toBe('Origin')
    expect(response?.headers.get('x-robots-tag')).toBe('noindex')
    expect(response?.headers.get('cache-control')).toBe('private, no-store')
    expect(response?.headers.get('link')).not.toContain('companies')
    const body = await response?.text()
    expect(body).not.toContain('# Company')
    if (method === 'HEAD') expect(body).toBe('')
  })

  it.each([
    ['Origin, Cookie', 'Origin, Cookie, Accept'],
    ['Cookie, aCcEpT', 'Cookie, aCcEpT'],
    ['*', '*'],
  ])('respects existing Vary keys on public Markdown (%s)', async (vary, expected) => {
    for (const kind of ['accept', 'suffix'] as const) {
      const response = await respondWithMarkdown({
        router: routerWith(ENTITY_LEAF),
        request: new Request('https://example.test/entities/1'),
        responseHeaders: new Headers({ vary }),
        status: 200,
        kind,
      })
      expect(response?.headers.get('vary')).toBe(expected)
      expect(response?.headers.get('content-signal')).toBe('search=yes, ai-input=yes, ai-train=no')
    }
  })

  it('answers a set whose read failed with the retry as a 503, though its page stays a 200: the Markdown holds none of it', async () => {
    for (const kind of ['accept', 'suffix'] as const) {
      const response = await respond({ routeId: '/ins/seturi/$cod', params: { cod: 'POP107D' }, loaderData: { failed: true } }, 200, kind)
      expect(response?.status).toBe(503)
      expect(response?.headers.get('retry-after')).toBe('5')
      expect(response?.headers.get('cache-control')).toBe('private, no-store')
      expect(await response?.text()).toContain('POP107D')
    }
  })

  it('never lets a cache keep a negotiated answer, which shares the HTML URL; the .md address keeps the route headers', async () => {
    const route = new Headers({ 'cache-control': 'public, s-maxage=300' })
    const negotiated = await respondWithMarkdown({ router: routerWith(ENTITY_LEAF), request: new Request('https://transparenta.eu/entities/4267117'), responseHeaders: route, status: 200, kind: 'accept' })
    const suffix = await respondWithMarkdown({ router: routerWith(ENTITY_LEAF), request: new Request('https://transparenta.eu/entities/4267117'), responseHeaders: route, status: 200, kind: 'suffix' })

    expect(negotiated?.headers.get('cache-control')).toBe('private, no-store')
    expect(suffix?.headers.get('cache-control')).toBe('public, s-maxage=300')
  })

  it('hands the renderer no query that holds a valid CNP: the markdown never repeats one (owner, 1 Dec 2026)', async () => {
    await respondWithMarkdown({
      router: routerWith(ENTITY_LEAF),
      request: new Request('https://transparenta.eu/entities/4267117?year=2023&ref=5990101401234'),
      responseHeaders: new Headers(),
      status: 200,
      kind: 'accept',
    })
    const { search } = renderEntityMarkdown.mock.lastCall?.[0] as { search: string }

    expect(search).toBe('')
  })

  it("hands the renderer the match's own validated search beside the redacted query (INS review finding 6)", async () => {
    await respondWithMarkdown({
      router: routerWith({ ...ENTITY_LEAF, search: { year: 2023 } }),
      request: new Request('https://transparenta.eu/entities/4267117?year=2023'),
      responseHeaders: new Headers(),
      status: 200,
      kind: 'accept',
    })
    expect((renderEntityMarkdown.mock.lastCall?.[0] as { matchSearch: unknown }).matchSearch).toEqual({ year: 2023 })
  })

  it('names the markdown twin with the page query, unless the query holds a valid CNP', () => {
    expect(markdownAlternateLink(new URL('https://transparenta.eu/companies/160796?plati=2024'))).toBe('</companies/160796.md?plati=2024>; rel="alternate"; type="text/markdown"')
    expect(markdownAlternateLink(new URL('https://transparenta.eu/companies/160796?ref=5990101401234'))).toBe('</companies/160796.md>; rel="alternate"; type="text/markdown"')
  })

  it('hands the renderer a re-encoded query, never the raw one', async () => {
    await respondWithMarkdown({
      router: routerWith(ENTITY_LEAF),
      request: new Request('https://transparenta.eu/entities/4267117?year=2023&x=](https://evil.example)'),
      responseHeaders: new Headers(),
      status: 200,
      kind: 'accept',
    })
    const { search } = renderEntityMarkdown.mock.lastCall?.[0] as { search: string }

    expect(search).toContain('year=2023')
    expect(search).not.toMatch(/[[\]()<>]/u)
  })

  it('carries a noindex variant policy over, and names the HTML view instead of a canonical it does not have', async () => {
    const variant = { ...ENTITY_LEAF, meta: [{ title: 'T' }, { name: 'robots', content: 'noindex,follow' }], links: [] }
    const response = await respond(variant)

    expect(response?.headers.get('x-robots-tag')).toBe('noindex')
    expect(response?.headers.get('link')).toContain('<https://transparenta.eu/entities/4267117>; rel="alternate"; type="text/html"')
  })

  it('reads the markdown-only sections for a GET, and nothing more for a HEAD', async () => {
    loadEntityMarkdownExtras.mockClear()
    await respond(ENTITY_LEAF)
    expect(loadEntityMarkdownExtras).toHaveBeenCalledTimes(1)
    expect(renderEntityMarkdown).toHaveBeenLastCalledWith(expect.objectContaining({ extras: { chapters: { status: 'unavailable' } } }))

    await respond(ENTITY_LEAF, 200, 'accept', 'HEAD')
    expect(loadEntityMarkdownExtras).toHaveBeenCalledTimes(1)
  })

  it('answers in HTML for a view the renderer does not cover (contracts, INS, profile)', async () => {
    hasEntityMarkdown.mockReturnValueOnce(false)

    expect(await respond(ENTITY_LEAF)).toBeNull()
  })

  it('ends with the page\'s own JSON-LD, as a fenced block', async () => {
    const leaf = { ...ENTITY_LEAF, headScripts: [{ type: 'application/ld+json', children: '{"@context":"https://schema.org","@graph":[]}' }] }
    const body = await (await respond(leaf))?.text()

    expect(body).toMatch(/```json\n\{"@context":"https:\/\/schema\.org","@graph":\[\]\}\n```\n$/u)
  })

  it('gives each of the page’s JSON-LD objects a block of its own: two in one are no JSON', async () => {
    const objects = [{ '@type': 'Dataset', name: 'A' }, { '@type': 'BreadcrumbList', itemListElement: [] }]
    const leaf = { ...ENTITY_LEAF, headScripts: objects.map((object) => ({ type: 'application/ld+json', children: JSON.stringify(object) })) }
    const body = (await (await respond(leaf))?.text()) ?? ''

    expect([...body.matchAll(/```json\n(.*?)\n```/gsu)].map(([, block]) => JSON.parse(block!))).toEqual(objects)
  })

  it('keeps the degraded 503 (past the SSR deadline) as a 503, with its Retry-After', async () => {
    const response = await respondWithMarkdown({
      router: routerWith(ENTITY_LEAF),
      request: new Request('https://transparenta.eu/entities/4267117'),
      responseHeaders: new Headers({ 'cache-control': 'no-store', 'retry-after': '5' }),
      status: 503,
      kind: 'accept',
    })

    expect(response?.status).toBe(503)
    expect(response?.headers.get('retry-after')).toBe('5')
    expect(response?.headers.get('x-robots-tag')).toBe('noindex')
  })

  it('writes every link from the public origin it is given, not the socket origin', async () => {
    const missing = await respondWithMarkdown({
      router: routerWith(null),
      request: new Request('http://10.0.0.7:3000/entities/1'),
      responseHeaders: new Headers(),
      status: 404,
      kind: 'accept',
      siteUrl: 'https://transparenta.eu',
    })

    expect(await missing?.text()).toContain('https://transparenta.eu/llms.txt')
    expect(missing?.headers.get('link')).toBe('</llms.txt>; rel="describedby"; type="text/plain"')
  })

  it('answers a missing page with a markdown 404', async () => {
    const response = await respond(null, 404)

    expect(response?.status).toBe(404)
    expect(response?.headers.get('content-type')).toBe('text/markdown; charset=utf-8')
    expect(await response?.text()).toContain('# Pagina nu există')
  })

  it('never echoes the requested path into a 404 body', async () => {
    const response = await respondWithMarkdown({
      router: routerWith(null),
      request: new Request('https://transparenta.eu/entities/[click](https://evil.example)'),
      responseHeaders: new Headers(),
      status: 404,
      kind: 'accept',
    })
    const body = (await response?.text()) ?? ''

    expect(body).not.toContain('evil.example')
    expect(body).not.toContain('/entities/')
  })

  it('answers a .md address on a page without markdown with a 404', async () => {
    expect((await respond({ routeId: '/national-budget/', loaderData: {} }, 200, 'suffix'))?.status).toBe(404)
  })

  it('lets a page without a renderer, or an errored render, answer in HTML', async () => {
    expect(await respond({ routeId: '/national-budget/', loaderData: {} })).toBeNull()
    expect(await respond(ENTITY_LEAF, 500)).toBeNull()
  })

  it('answers the landing in markdown although its route has no loader: its markdown comes from static modules', async () => {
    const landing = {
      routeId: '/',
      meta: [{ title: 'Transparenta.eu – Date publice, pe înțeles' }, { name: 'description', content: 'D.' }, { name: 'robots', content: 'index,follow' }],
      links: [{ rel: 'canonical', href: 'https://transparenta.eu' }],
    }
    const response = await respondWithMarkdown({
      router: routerWith(landing),
      request: new Request('https://transparenta.eu/'),
      responseHeaders: new Headers({ 'cache-control': 'private, no-store' }),
      status: 200,
      kind: 'suffix',
    })

    expect(response?.status).toBe(200)
    expect(response?.headers.get('content-type')).toBe('text/markdown; charset=utf-8')
    expect(response?.headers.get('cache-control')).toBe('private, no-store')
    expect(await response?.text()).toBe('# Transparenta.eu\n')
    expect(renderLandingMarkdown).toHaveBeenLastCalledWith(expect.objectContaining({
      head: { title: 'Transparenta.eu – Date publice, pe înțeles', description: 'D.', canonical: 'https://transparenta.eu', robots: 'index,follow' },
      locale: 'ro',
    }))
  })

  it('sends no body to a HEAD request, for a page and for a 404', async () => {
    const response = await respond(ENTITY_LEAF, 200, 'accept', 'HEAD')
    const missing = await respond(null, 404, 'accept', 'HEAD')

    expect(await response?.text()).toBe('')
    expect(response?.headers.get('x-markdown-tokens')).toBe('5')
    expect(missing?.status).toBe(404)
    expect(await missing?.text()).toBe('')
  })
})

describe('hasMarkdownRenderer', () => {
  it('is true only for a route with a renderer', async () => {
    expect(hasMarkdownRenderer(routerWith(ENTITY_LEAF))).toBe(true)
    expect(hasMarkdownRenderer(routerWith({ routeId: '/' }))).toBe(true)
    expect(hasMarkdownRenderer(routerWith({ routeId: '/national-budget/' }))).toBe(false)
  })

  it('names a company profile’s markdown only while the company is open (PRIV-GC4D), so a closed one advertises no .md', () => {
    expect(hasMarkdownRenderer(routerWith({ routeId: '/companies/$cui', loaderData: { cui: '1', seo: { open: true } } }))).toBe(true)
    expect(hasMarkdownRenderer(routerWith({ routeId: '/companies/$cui', loaderData: { cui: '1', seo: { open: false } } }))).toBe(false)
  })
})

describe('markdownAlternateLink', () => {
  it('names the landing page\'s markdown at /index.md, and any other page\'s at its path plus .md', () => {
    expect(markdownAlternateLink(new URL('https://transparenta.eu/'))).toBe('</index.md>; rel="alternate"; type="text/markdown"')
    expect(markdownAlternateLink(new URL('https://transparenta.eu/?lang=en'))).toBe('</index.md?lang=en>; rel="alternate"; type="text/markdown"')
    expect(markdownAlternateLink(new URL('https://transparenta.eu/entities/4267117'))).toBe('</entities/4267117.md>; rel="alternate"; type="text/markdown"')
  })
})

describe('htmlVariesOnAccept', () => {
  const page = (path: string, headers: Record<string, string> = { accept: 'text/html' }) => new Request(`https://transparenta.eu${path}`, { headers })
  const ON = { CLOUDFLARE_PUBLIC_HTML: 'true' }

  it('leaves Vary: Accept off a render the paired Cloudflare rule may share, so the landing keeps its shared HTML', () => {
    expect(htmlVariesOnAccept(page('/'), ON)).toBe(false)
  })

  it('names Vary: Accept on every other HTML answer of a page with a markdown twin', () => {
    expect(htmlVariesOnAccept(page('/'), {})).toBe(true)
    expect(htmlVariesOnAccept(page('/', { accept: 'text/html', cookie: 'user-locale=en' }), ON)).toBe(true)
    expect(htmlVariesOnAccept(page('/?lang=en'), ON)).toBe(true)
    expect(htmlVariesOnAccept(page('/entities/4267117'), ON)).toBe(true)
  })
})
