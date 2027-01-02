import { beforeEach, describe, expect, it, vi } from 'vitest'

/** Through the real server entry: which requests reach the framework's handler, which is stood in for, and with which `Accept`. */
const start = vi.hoisted(() => ({ requests: [] as Request[] }))

vi.mock('@tanstack/react-start/server', () => ({
  createStartHandler: () => async (request: Request) => {
    start.requests.push(request)
    return new Response('answered by a route')
  },
  defaultStreamHandler: vi.fn(),
  getResponseStatus: vi.fn(),
}))
vi.mock('@/lib/i18n-server-catalogs', () => ({ installServerCatalogs: () => undefined }))
vi.mock('@/lib/i18n-request-scope', () => ({ installRequestScopedI18n: () => undefined, runWithRequestI18n: <T>(callback: () => T) => callback() }))

const server = (await import('./server')).default as unknown as { readonly fetch: (request: Request) => Promise<Response> }
const ask = (path: string, init: RequestInit) => server.fetch(new Request(`https://transparenta.eu${path}`, init))
const json = { accept: 'application/json, text/event-stream', 'content-type': 'application/json' }

describe('src/server.ts, the methods an address takes', () => {
  beforeEach(() => {
    start.requests.length = 0
  })

  it('answers 405 itself to a method the address does not take', async () => {
    for (const path of ['/no-such-page', '/api/no-such-address', '/']) {
      const response = await ask(path, { method: 'POST', headers: json, body: '{}' })
      expect(response.status).toBe(405)
      expect(response.headers.get('allow')).toBe('GET, HEAD, OPTIONS')
    }
    expect(start.requests).toHaveLength(0)
  })

  it('hands a GraphQL POST to its route untouched', async () => {
    const response = await ask('/api/v1/graphql', { method: 'POST', headers: json, body: '{"query":"{ ok }"}' })

    expect(await response.text()).toBe('answered by a route')
    expect(start.requests).toHaveLength(1)
    expect(start.requests[0]!.headers.get('accept')).toBe(json.accept)
    expect(await start.requests[0]!.text()).toBe('{"query":"{ ok }"}')
  })

  it.each(['/api/no-such-address', '/assets/no-such-file.css', '/_build/no-such-file.js'])('lets the router answer a GET of %s, whatever its Accept', async (path) => {
    await ask(path, { headers: { accept: 'application/json' } })

    expect(start.requests[0]!.headers.get('accept')).toBe('application/json, text/html;q=0.01')
  })
})
