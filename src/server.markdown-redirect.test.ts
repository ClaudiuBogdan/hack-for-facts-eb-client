import { describe, expect, it, vi } from 'vitest'

/** Through the real server entry: where a `.md` address the router redirects goes. The framework's handler is stood in for. */
const start = vi.hoisted(() => ({ location: '' }))

vi.mock('@tanstack/react-start/server', () => ({
  createStartHandler: () => async () => new Response(null, { status: 301, headers: { location: start.location } }),
  defaultStreamHandler: vi.fn(),
  getResponseStatus: vi.fn(),
}))
vi.mock('@/lib/i18n-server-catalogs', () => ({ installServerCatalogs: () => undefined }))
vi.mock('@/lib/i18n-request-scope', () => ({ installRequestScopedI18n: () => undefined, runWithRequestI18n: <T>(callback: () => T) => callback() }))

const server = (await import('./server')).default as unknown as { readonly fetch: (request: Request) => Promise<Response> }

describe('a redirected .md address', () => {
  it.each([
    ['/entities/4267117', '/entities/4267117.md'],
    ['/companies/1590082?lang=en', '/companies/1590082.md?lang=en'],
    // No markdown there: the page itself, never an address that does not exist.
    ['/public-enterprises/10874881', '/public-enterprises/10874881'],
    ['/ngos/18870966?lang=en', '/ngos/18870966?lang=en'],
  ])('moved to %s, answers %s', async (location, expected) => {
    start.location = location

    const response = await server.fetch(new Request('https://transparenta.eu/entities/1.md'))

    expect(response.headers.get('location')).toBe(expected)
  })
})
