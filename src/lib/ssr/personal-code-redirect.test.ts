import { describe, expect, it } from 'vitest'
import { uncachedWhenLocationHoldsCnp } from './personal-code-redirect'

const redirect = (status: number, location: string, headers: Record<string, string> = {}) => new Response(null, { status, headers: { location, ...headers } })

describe('uncachedWhenLocationHoldsCnp: no cache keeps a redirect to an address with a valid CNP (owner, 1 Dec 2026)', () => {
  it('marks a 301 or a 307 whose Location holds a valid CNP no-store, for browsers and the CDN', () => {
    for (const response of [redirect(301, '/companies/160796?ref=5990101401234'), redirect(307, '/companies/5990101401234')]) {
      const out = uncachedWhenLocationHoldsCnp(response)

      expect(out.status).toBe(response.status)
      expect(out.headers.get('location')).toBe(response.headers.get('location'))
      expect(out.headers.get('cache-control')).toBe('no-store')
      expect(out.headers.get('cdn-cache-control')).toBe('no-store')
    }
  })

  it('leaves any other response as it was: a redirect without one, a page', () => {
    const plain = redirect(301, '/companies/160796', { 'cache-control': 'public, max-age=60' })
    const page = new Response('<p>5990101401234</p>', { status: 200 })

    expect(uncachedWhenLocationHoldsCnp(plain)).toBe(plain)
    expect(uncachedWhenLocationHoldsCnp(page)).toBe(page)
    // 13 digits that are no CNP (month 45): the owner's rule is the CNP check, not the length.
    expect(uncachedWhenLocationHoldsCnp(redirect(301, '/companies/1234567890123')).headers.get('cache-control')).toBeNull()
  })
})
