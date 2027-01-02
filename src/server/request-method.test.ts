import { describe, expect, it } from 'vitest'
import { refuseRequest } from './request-method'

const ask = (method: string, path: string) => refuseRequest(new Request(`https://transparenta.eu${path}`, { method }))

describe('refuseRequest', () => {
  it.each(['/', '/entities/4267117', '/robots.txt', '/no-such-page', '/api/no-such-address', '/api/pnrr/overview', '/sitemap.xml'])('%s is only read', (path) => {
    expect(ask('GET', path)).toBeNull()
    expect(ask('HEAD', path)).toBeNull()
    for (const method of ['POST', 'PUT', 'PATCH', 'DELETE', 'PROPFIND']) {
      const response = ask(method, path)
      expect(response?.status).toBe(405)
      expect(response?.headers.get('allow')).toBe('GET, HEAD, OPTIONS')
      expect(response?.headers.get('cache-control')).toBe('no-store')
    }
  })

  it.each(['/api/v1/graphql', '/api/v1/graphql/', '/api/v1/graphql?x=1', '/api/v1/GraphQL'])('%s takes a POST alone', (path) => {
    expect(ask('POST', path)).toBeNull()
    expect(ask('GET', path)?.status).toBe(405)
    expect(ask('GET', path)?.headers.get('allow')).toBe('POST, OPTIONS')
  })

  it.each([
    ['/', 'GET, HEAD, OPTIONS'],
    ['/api/v1/graphql', 'POST, OPTIONS'],
    ['/backend/api/v1/short-links', 'GET, HEAD, POST, PUT, PATCH, DELETE, OPTIONS'],
  ])('OPTIONS %s names the methods it takes', (path, allow) => {
    const response = ask('OPTIONS', path)
    expect(response?.status).toBe(204)
    expect(response?.headers.get('allow')).toBe(allow)
  })

  it('an address of a server function does not exist: the site has none', () => {
    for (const method of ['GET', 'HEAD', 'POST', 'OPTIONS']) expect(ask(method, '/_serverFn/abc')?.status).toBe(404)
  })
})

/** A route that takes a method the list leaves out would answer 405, so every handler in `src/routes` is asked for. */
const sources = import.meta.glob<string>(['/src/routes/**/*.{ts,tsx}', '!/src/routes/**/*.test.{ts,tsx}'], { query: '?raw', import: 'default', eager: true })
const handlers = Object.values(sources).flatMap((source) => {
  const path = /createFileRoute\(\s*['"]([^'"]+)['"]/u.exec(source)?.[1]
  const [, block] = source.split(/\bhandlers:/u)
  if (!path || !block) return []
  return [...block.matchAll(/\b(GET|HEAD|POST|PUT|PATCH|DELETE):/gu)].map(([, method]) => ({ method: method!, path: path.replace(/\$\w*/gu, 'x') }))
})

describe('the routes with handlers of their own', () => {
  it('are found', () => {
    expect(handlers).toContainEqual({ method: 'POST', path: '/api/v1/graphql' })
    expect(handlers).toContainEqual({ method: 'PATCH', path: '/backend/x' })
    expect(handlers).toContainEqual({ method: 'GET', path: '/sitemap.xml' })
  })

  it.each(handlers)('$method $path reaches its handler', ({ method, path }) => {
    expect(ask(method, path)).toBeNull()
  })
})
