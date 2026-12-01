import { randomBytes, webcrypto } from 'node:crypto'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { issuer, key } = vi.hoisted(() => ({
  issuer: 'https://app.clerk.accounts.dev',
  key: 'pk_test_' + Buffer.from('app.clerk.accounts.dev$').toString('base64'),
}))
vi.mock('@/config/env', () => ({
  env: { VITE_CLERK_PUBLISHABLE_KEY: key },
  getApiBaseUrl: () => 'http://api.example.test',
  getSiteUrl: () => 'https://web.example.test',
}))

import { prepareApiRequest, readSsrUserId } from '@/lib/api/request-credentials'
import { inspectClerkCookies, isFreshClerkSession } from '@/lib/auth/session-cookie'
import { clerkCookieSuffix } from '@/lib/auth/session-hint'
import { createServerMemo } from './server-memo'
import { withSessionScope } from './session-scope'

const now = Math.floor(Date.now() / 1000)
const token = (sub = 'user_alice', claims: Record<string, unknown> = {}) =>
  `header.${Buffer.from(JSON.stringify({ iss: issuer, sub, sid: `session_${sub}`, iat: now - 20, exp: now + 240, ...claims }), 'utf8').toString('base64url')}.signature`
const api = 'http://api.example.test/api/v1/graphql'
const web = 'https://web.example.test'

beforeEach(() => {
  vi.stubGlobal('window', undefined)
  vi.stubGlobal('crypto', webcrypto)
  vi.stubEnv('INTERNAL_API_URL', 'http://api.example.test')
  vi.stubEnv('AUTH_DOCUMENT_RELAY_KEY', randomBytes(32).toString('base64url'))
})

describe('Clerk cookie selection', () => {
  it('uses the newer same-instance token and ignores a sibling UAT or session', async () => {
    const suffix = await clerkCookieSuffix(key)
    const scoped = token()
    const newer = token('user_alice', { iat: now - 5 })
    const foreign = token('user_foreign', { iss: 'https://other.clerk.accounts.dev' })
    const selected = await inspectClerkCookies(`__session=${foreign}; __session_${suffix}=${scoped}; __client_uat=0`, key)
    expect(selected.session?.token).toBe(scoped)
    expect((await inspectClerkCookies(`__session=${newer}; __session_${suffix}=${scoped}`, key)).session?.token).toBe(newer)
    expect((await inspectClerkCookies(`__session=${foreign}; __client_uat=123`, key)).mayRestore).toBe(false)
  })

  it('defers conflicting identities, newer UAT and duplicates to Clerk and honors instance sign-out', async () => {
    const suffix = await clerkCookieSuffix(key)
    const actor = token()
    const scoped = `__session_${suffix}=${actor}`
    expect(await inspectClerkCookies(`${scoped}; __client_uat_${suffix}=0`, key)).toEqual({ session: null, mayRestore: false, hasSessionMarker: false })
    expect(await inspectClerkCookies(`${scoped}; ${scoped}; __client_uat_${suffix}=1`, key)).toEqual({ session: null, mayRestore: true, hasSessionMarker: true })
    expect((await inspectClerkCookies(`${scoped}; __session=${token('user_other')}`, key)).session).toBeNull()
    expect((await inspectClerkCookies(`${scoped}; __client_uat_${suffix}=${now}`, key)).session).toBeNull()
    const expiring = (await inspectClerkCookies(`__session=${token('user_alice', { exp: now + 2 })}`, key)).session
    expect(expiring && isFreshClerkSession(expiring, now)).toBe(false)
    const fresh = (await inspectClerkCookies(scoped, key)).session
    expect(fresh && isFreshClerkSession(fresh, now)).toBe(true)
  })
})

describe('SSR session', () => {
  it('isolates overlapping requests and verifies the selected cookie before using its identity', async () => {
    const verify = vi.fn(async () => new Response(null, { status: 204 }))
    vi.stubGlobal('fetch', verify)
    const suffix = await clerkCookieSuffix(key)
    const capture = async (value?: string) => withSessionScope(new Request(web + '/page', {
      headers: value ? { cookie: `__session_${suffix}=${value}; preferences=private` } : {},
    }), async () => {
      await Promise.resolve()
      const headers = new Headers(prepareApiRequest(api, {}).init.headers)
      expect(new Headers(prepareApiRequest(api, {}, false).init.headers).has('cookie')).toBe(false)
      expect(new Headers(prepareApiRequest('https://other.example.test/api/v1/graphql', {}).init.headers).has('cookie')).toBe(false)
      return Response.json({ userId: readSsrUserId(), cookie: headers.get('cookie') }, { headers: { 'cache-control': 'public, max-age=60' } })
    })
    const a = token('user_alice')
    const b = token('user_bob')
    const [alice, bob, anonymous] = await Promise.all([capture(a), capture(b), capture()])
    expect(await alice.json()).toEqual({ userId: 'user_alice', cookie: `__session=${a}` })
    expect(await bob.json()).toEqual({ userId: 'user_bob', cookie: `__session=${b}` })
    expect(await anonymous.json()).toEqual({ userId: null, cookie: null })
    expect(verify).toHaveBeenCalledTimes(2)
    expect(alice.headers.get('cache-control')).toBe('no-store')
    expect(anonymous.headers.get('cache-control')).toBe('public, max-age=60')
    expect(anonymous.headers.get('vary')).toBe('Cookie')
  })

  it('keeps authenticated reads out of shared SSR memo entries and treats a refused cookie as anonymous', async () => {
    const memo = createServerMemo<string>(60_000)
    vi.stubGlobal('fetch', vi.fn(async (_url, init: RequestInit) =>
      new Response(null, { status: new Headers(init.headers).get('cookie') === `__session=${token('user_refused')}` ? 401 : 204 })))
    const capture = (name?: string) => withSessionScope(new Request(web + '/page', {
      headers: name ? { cookie: `__session=${token(name)}` } : {},
    }), async () => new Response(await memo('address', async () => readSsrUserId() ?? 'public')))
    expect(await (await capture('user_alice')).text()).toBe('user_alice')
    expect(await (await capture()).text()).toBe('public')
    expect(await (await capture('user_bob')).text()).toBe('user_bob')
    expect(await (await capture('user_refused')).text()).toBe('public')
    expect(await (await capture()).text()).toBe('public')
  })

  it('restores an expired session through a clean Clerk callback without exposing the original path', async () => {
    const cookie = `__session=${token('user_alice', { exp: now - 30 })}`
    const clerkCookies = ['__session=new-token; Path=/; Secure', '__client_uat=123; Path=/; Secure']
    const ask = vi.fn(async (endpoint: URL, init: RequestInit) => {
      expect(endpoint.pathname).toBe('/api/v1/auth/document-session')
      const body = JSON.parse(String(init.body)) as { origin: string; query: string }
      const query = new URLSearchParams(body.query)
      expect(body.origin).toBe(web)
      expect(body.query).not.toContain('private-filter')
      if (query.has('__clerk_handshake_nonce')) {
        const headers = new Headers()
        for (const entry of clerkCookies) headers.append('set-cookie', entry)
        return new Response(null, { status: 204, headers })
      }
      const callback = `${web}/auth/session-callback?${query}`
      return new Response(null, { status: 307, headers: { location: `${issuer}/v1/client/handshake?redirect_url=${encodeURIComponent(callback)}` } })
    })
    vi.stubGlobal('fetch', ask)
    const render = vi.fn(async () => new Response('rendered'))
    const path = '/page?search=private-filter&tag=a%2Bb&tag=%2F12&page=3'
    const first = await withSessionScope(new Request(web + path, { headers: { cookie, accept: 'text/html' } }), render)
    expect(first.status).toBe(303)
    expect(first.headers.get('cache-control')).toBe('private, no-store')
    expect(first.headers.get('referrer-policy')).toBe('no-referrer')
    expect(render).not.toHaveBeenCalled()
    const location = new URL(first.headers.get('location') ?? '')
    const callback = new URL(location.searchParams.get('redirect_url') ?? '')
    expect(callback.pathname).toBe('/auth/session-callback')
    expect(callback.searchParams.has('search')).toBe(false)
    callback.searchParams.set('__clerk_handshake_nonce', 'fixture-nonce')
    const flowCookie = first.headers.getSetCookie()[0]?.split(';')[0]
    const returned = await withSessionScope(new Request(callback, {
      headers: { cookie: `${cookie}; ${flowCookie}`, accept: 'text/html' },
    }), render)
    expect(returned.status).toBe(303)
    expect(returned.headers.get('location')).toBe(path)
    expect(returned.headers.getSetCookie()).toEqual([...clerkCookies, expect.stringContaining('Max-Age=0'), expect.stringContaining('Max-Age=60')])
  })

  it('does not redirect a callback to a scheme-relative URL after path normalization', async () => {
    const state = '67916eb6-d7a6-42f3-b548-7124ad5b4b1f'
    const cookie = `__Host-ta-auth-return-${state}=${encodeURIComponent('/page/..//other.example.org')}`
    const ask = vi.fn()
    vi.stubGlobal('fetch', ask)
    const response = await withSessionScope(new Request(`${web}/auth/session-callback?state=${state}`, {
      headers: { cookie, accept: 'text/html' },
    }), async () => new Response('rendered'))
    expect(response.headers.get('location')).toBe('/')
    expect(ask).not.toHaveBeenCalled()
  })

  it('does not redirect a markdown read with stale cookies or render an expired user', async () => {
    const ask = vi.fn()
    vi.stubGlobal('fetch', ask)
    const response = await withSessionScope(new Request(web + '/page', {
      headers: { accept: 'text/html', cookie: `__session=${token('user_alice', { exp: now - 30 })}` },
    }), async () => new Response(readSsrUserId() ?? 'anonymous'), { allowRecovery: false })
    expect(await response.text()).toBe('anonymous')
    expect(response.headers.get('cache-control')).toBe('no-store')
    expect(ask).not.toHaveBeenCalled()
  })

  it.each([204, 401])('relays immediate %s cookie updates and avoids a recovery loop', async (status) => {
    const updates = ['__session=updated; Path=/; Secure', '__client_uat=0; Path=/; Secure']
    const headers = new Headers()
    for (const update of updates) headers.append('set-cookie', update)
    const ask = vi.fn(async () => new Response(null, { status, headers }))
    vi.stubGlobal('fetch', ask)
    const cookie = `__session=${token('user_alice', { exp: now - 30 })}`
    const render = vi.fn(async () => new Response(readSsrUserId() ?? 'anonymous'))
    const address = web + '/page?search=filter'
    const response = await withSessionScope(new Request(address, { headers: { cookie, accept: 'text/html' } }), render)

    expect(response.status).toBe(303)
    expect(response.headers.get('location')).toBe('/page?search=filter')
    expect(response.headers.getSetCookie()).toEqual([...updates, expect.stringContaining('Max-Age=60')])
    expect(render).not.toHaveBeenCalled()

    const cooldown = response.headers.getSetCookie()[2]?.split(';')[0]
    const followed = await withSessionScope(new Request(address, {
      headers: { cookie: `${cookie}; ${cooldown}`, accept: 'text/html' },
    }), render)
    expect(await followed.text()).toBe('anonymous')
    expect(ask).toHaveBeenCalledTimes(1)
  })
})
