import { describe, expect, it, vi } from 'vitest'

vi.mock('@/config/env', () => ({
  env: { VITE_CLERK_PUBLISHABLE_KEY: 'test-key' },
  getApiBaseUrl: () => 'http://api.example.test',
}))

import { prepareApiRequest } from '@/lib/api/request-credentials'
import { clerkSessionCookie } from '@/lib/auth/session-cookie'
import { clerkCookieSuffix } from '@/lib/auth/session-hint'
import { createServerMemo } from './server-memo'
import { withSessionScope } from './session-scope'

describe('SSR session', () => {
  it('isolates overlapping requests and keeps only this app’s session on API reads', async () => {
    vi.stubGlobal('window', undefined)
    vi.stubGlobal('crypto', (await import('node:crypto')).webcrypto)
    const suffix = await clerkCookieSuffix('test-key')
    const cookie = (value: string) => `__session=other.jwt.token; __session_${suffix}=${value}; preferences=private`
    const request = (value?: string) => new Request('https://web.example.test/page', {
      headers: value ? { cookie: cookie(value) } : {},
    })
    const api = 'http://api.example.test/api/v1/graphql'
    const capture = async (value?: string) => withSessionScope(request(value), async () => {
      await Promise.resolve()
      const headers = new Headers(prepareApiRequest(api, {}).init.headers)
      expect(new Headers(prepareApiRequest(api, {}, false).init.headers).has('cookie')).toBe(false)
      expect(new Headers(prepareApiRequest('https://other.example.test/api/v1/graphql', {}).init.headers).has('cookie')).toBe(false)
      return new Response(headers.get('cookie') ?? 'anonymous', { headers: { 'cache-control': 'public, max-age=60' } })
    })
    const [alice, bob, anonymous] = await Promise.all([capture('alice.jwt.sig'), capture('bob.jwt.sig'), capture()])
    expect(await alice.text()).toBe('__session=alice.jwt.sig')
    expect(await bob.text()).toBe('__session=bob.jwt.sig')
    expect(await anonymous.text()).toBe('anonymous')
    expect(alice.headers.get('cache-control')).toBe('no-store')
    expect(anonymous.headers.get('cache-control')).toBe('public, max-age=60')
    expect(anonymous.headers.get('vary')).toBe('Cookie')
  })

  it('ignores a stale JWT after sign-out and rejects duplicate cookie names', async () => {
    vi.stubGlobal('crypto', (await import('node:crypto')).webcrypto)
    const suffix = await clerkCookieSuffix('test-key')
    const instance = `__session_${suffix}=stale.jwt.sig`
    await expect(clerkSessionCookie(`${instance}; __client_uat_${suffix}=0; __session=other.jwt.sig`, 'test-key')).resolves.toBeNull()
    await expect(clerkSessionCookie(`${instance}; ${instance}`, 'test-key')).resolves.toBeNull()
  })

  it('keeps authenticated reads out of shared SSR memo entries', async () => {
    vi.stubGlobal('window', undefined)
    const memo = createServerMemo<string>(60_000)
    const api = 'http://api.example.test/api/v1/graphql'
    const capture = (name?: string) => withSessionScope(new Request('https://web.example.test/page', {
      headers: name ? { cookie: `__session=${name}.jwt.sig` } : {},
    }), async () => new Response(await memo('address', async () => {
      await Promise.resolve()
      return new Headers(prepareApiRequest(api, {}).init.headers).get('cookie') ?? 'public'
    })))
    const alice = await capture('alice')
    const [guest, bob] = await Promise.all([capture(), capture('bob')])
    expect(await alice.text()).toBe('__session=alice.jwt.sig')
    expect(await guest.text()).toBe('public')
    expect(await bob.text()).toBe('__session=bob.jwt.sig')
    expect(await (await capture()).text()).toBe('public')
  })
})
