import { describe, expect, it } from 'vitest'
import { createPublicPageCacheHeaders, HTML_CACHE_CANDIDATE } from '@/lib/http-cache'
import { canSharePublicHtml, finalizePublicHtml } from './public-html-cache'

const request = (path = '/', headers: HeadersInit = {}, method = 'GET') =>
  new Request(`https://dev-chronos.transparenta.eu${path}`, { headers, method })
const candidate = {
  ...createPublicPageCacheHeaders({ canonicalHtml: true, sharedMaxAgeSeconds: 60, staleWhileRevalidateSeconds: 0 }),
  'content-type': 'text/html; charset=utf-8',
}
const cf = 'Cloudflare-CDN-Cache-Control'

describe('canonical public HTML', () => {
  it('limits homepage mode to cookie-free canonical production homepage GETs', () => {
    const homepage = 'https://transparenta.eu/'
    expect(canSharePublicHtml(new Request(homepage, { headers: { accept: 'text/html' } }), true)).toBe(true)
    const excluded = [
      new Request('https://dev-chronos.transparenta.eu/'),
      new Request('https://transparenta.eu/primarie'),
      new Request('https://transparenta.eu/?q=test'),
      new Request(homepage, { headers: { cookie: '__session=test-only' } }),
      new Request(homepage, { headers: { cookie: 'ui-theme=dark' } }),
      new Request(homepage, { headers: { authorization: 'Bearer test-only' } }),
      new Request(homepage, { headers: { accept: 'text/markdown' } }),
      new Request(homepage, { method: 'HEAD' }),
    ]
    for (const alternate of excluded) expect(canSharePublicHtml(alternate, true)).toBe(false)
  })

  it('enforces expiry on the production homepage even if origin is unavailable', () => {
    const headers = finalizePublicHtml(new Response(null, { headers: candidate }), true, true).headers
    expect(headers.get(cf)).toBe('public, max-age=300, must-revalidate, stale-if-error=0')
    expect(headers.get('Cache-Control')).toBe('private, no-store')
    expect(headers.get('CDN-Cache-Control')).toBe('no-store')
    expect(headers.has(HTML_CACHE_CANDIDATE)).toBe(false)
  })

  it('shares an address across Clerk sessions after default preference cookies have expired', () => {
    for (const cookie of ['', '__session=test-only; __client_uat=123']) {
      expect(canSharePublicHtml(request('/primarie', { cookie }))).toBe(true)
    }
  })

  it('preserves personalized, negotiated, private, query and partial requests', () => {
    for (const cookie of ['__session=test-only; user-currency=RON; user-inflation-adjusted=false', 'user-locale=en', 'user-currency=USD', 'ui-theme=dark', 'user-inflation-adjusted=true', 'page-notices-dismissed=foo', 'user-locale=ro; user-locale=en']) {
      expect(canSharePublicHtml(request('/', { cookie }))).toBe(false)
    }
    for (const path of ['/?q=abc', '/settings', '/share/secret', '/unsubscribe/secret', '/companies/1', '/entities/1.md', '/api/v1/graphql']) {
      expect(canSharePublicHtml(request(path))).toBe(false)
    }
    const bypassHeaders: ReadonlyArray<Record<string, string>> = [
      { accept: 'text/markdown' }, { authorization: 'Bearer test' }, { range: 'bytes=0-5' }, { 'x-tsr-serverfn': 'true' },
    ]
    for (const headers of bypassHeaders) expect(canSharePublicHtml(request('/', headers))).toBe(false)
    expect(canSharePublicHtml(request('/', {}, 'POST'))).toBe(false)
  })

  it('grants a short TTL only to the paired CDN, and removes the private route marker', () => {
    const headers = finalizePublicHtml(new Response(null, { headers: candidate }), true).headers
    expect(headers.get(cf)).toBe('public, max-age=300, must-revalidate')
    expect(headers.get('Cache-Control')).toBe('private, no-store')
    expect(headers.get('CDN-Cache-Control')).toBe('no-store')
    expect(headers.has(HTML_CACHE_CANDIDATE)).toBe(false)
  })

  it('keeps failure, cookie-setting, unapproved and alternate responses uncacheable', () => {
    const responses = [
      new Response(null, { headers: candidate, status: 500 }),
      new Response(null, { headers: { ...candidate, 'set-cookie': 'v=1' } }),
      new Response(null, { headers: { ...candidate, vary: 'Cookie' } }),
      new Response(null, { headers: { ...candidate, 'content-type': 'text/markdown' } }),
      new Response(null, { headers: { 'cache-control': 'no-store' } }),
    ]
    for (const response of responses) {
      expect(finalizePublicHtml(response, true).headers.get(cf)).toBeNull()
    }
    expect(finalizePublicHtml(new Response(null, { headers: candidate }), false).headers.get(cf)).toBeNull()
  })
})
