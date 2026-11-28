import { describe, expect, it, vi } from 'vitest'

const renderEntityMarkdown = vi.hoisted(() => vi.fn((_input: unknown) => '# Municipiul Bucuresti\n'))
vi.mock('@/features/entities/agent/entity-markdown', () => ({ renderEntityMarkdown }))

const { CONTENT_SIGNAL, hasMarkdownRenderer, respondWithMarkdown } = await import('./markdown-response')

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
  meta: [{ title: 'Municipiul Bucuresti — Buget 2025 — Transparenta.eu' }, { name: 'description', content: 'D.' }],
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
    const response = respond(ENTITY_LEAF)

    expect(response?.status).toBe(200)
    expect(response?.headers.get('content-type')).toBe('text/markdown; charset=utf-8')
    expect(response?.headers.get('vary')).toBe('Accept')
    expect(response?.headers.get('content-signal')).toBe(CONTENT_SIGNAL)
    expect(response?.headers.get('cache-control')).toBe('private, no-store')
    expect(response?.headers.get('cdn-cache-control')).toBe('no-store')
    expect(response?.headers.get('link')).toBe('<https://transparenta.eu/entities/4267117>; rel="canonical"')
    expect(response?.headers.get('x-markdown-tokens')).toBe('5')
    expect(await response?.text()).toBe('# Municipiul Bucuresti\n')
    expect(renderEntityMarkdown).toHaveBeenLastCalledWith(expect.objectContaining({
      head: { title: 'Municipiul Bucuresti — Buget 2025 — Transparenta.eu', description: 'D.', canonical: 'https://transparenta.eu/entities/4267117' },
      locale: 'ro',
      search: '',
    }))
  })

  it('never lets a cache keep a negotiated answer, which shares the HTML URL; the .md address keeps the route headers', () => {
    const route = new Headers({ 'cache-control': 'public, s-maxage=300' })
    const negotiated = respondWithMarkdown({ router: routerWith(ENTITY_LEAF), request: new Request('https://transparenta.eu/entities/4267117'), responseHeaders: route, status: 200, kind: 'accept' })
    const suffix = respondWithMarkdown({ router: routerWith(ENTITY_LEAF), request: new Request('https://transparenta.eu/entities/4267117'), responseHeaders: route, status: 200, kind: 'suffix' })

    expect(negotiated?.headers.get('cache-control')).toBe('private, no-store')
    expect(suffix?.headers.get('cache-control')).toBe('public, s-maxage=300')
  })

  it('hands the renderer a re-encoded query, never the raw one', () => {
    respondWithMarkdown({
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

  it('keeps the degraded 503 (past the SSR deadline) as a 503', () => {
    expect(respond(ENTITY_LEAF, 503)?.status).toBe(503)
  })

  it('answers a missing page with a markdown 404', async () => {
    const response = respond(null, 404)

    expect(response?.status).toBe(404)
    expect(response?.headers.get('content-type')).toBe('text/markdown; charset=utf-8')
    expect(await response?.text()).toContain('# Pagina nu există')
  })

  it('never echoes the requested path into a 404 body', async () => {
    const response = respondWithMarkdown({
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

  it('answers a .md address on a page without markdown with a 404', () => {
    expect(respond({ routeId: '/national-budget/', loaderData: {} }, 200, 'suffix')?.status).toBe(404)
  })

  it('lets a page without a renderer, or an errored render, answer in HTML', () => {
    expect(respond({ routeId: '/national-budget/', loaderData: {} })).toBeNull()
    expect(respond(ENTITY_LEAF, 500)).toBeNull()
  })

  it('sends no body to a HEAD request', async () => {
    const response = respond(ENTITY_LEAF, 200, 'accept', 'HEAD')

    expect(await response?.text()).toBe('')
    expect(response?.headers.get('x-markdown-tokens')).toBe('5')
  })
})

describe('hasMarkdownRenderer', () => {
  it('is true only for a route with a renderer', () => {
    expect(hasMarkdownRenderer(routerWith(ENTITY_LEAF))).toBe(true)
    expect(hasMarkdownRenderer(routerWith({ routeId: '/national-budget/' }))).toBe(false)
  })
})
