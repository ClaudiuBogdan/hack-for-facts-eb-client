import { webcrypto } from 'node:crypto'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { issuer, key } = vi.hoisted(() => ({
  issuer: 'https://app.clerk.accounts.dev',
  key: 'pk_test_' + Buffer.from('app.clerk.accounts.dev$').toString('base64'),
}))
vi.mock('@/config/env', () => ({
  env: { VITE_CLERK_PUBLISHABLE_KEY: key },
  getApiBaseUrl: () => 'http://api.example.test',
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
    expect(await inspectClerkCookies(`${scoped}; __client_uat_${suffix}=0`, key)).toEqual({ session: null, mayRestore: false })
    expect(await inspectClerkCookies(`${scoped}; ${scoped}; __client_uat_${suffix}=1`, key)).toEqual({ session: null, mayRestore: true })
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

  it.each(['text/html', 'text/markdown'])('leaves token renewal to the browser on a %s request with an expired cookie', async (accept) => {
    const verify = vi.fn()
    vi.stubGlobal('fetch', verify)
    const address = `${web}/page?search=filter&tag=a%2Bb&tag=%2F12`
    const request = new Request(address, {
      headers: { accept, cookie: `__session=${token('user_alice', { exp: now - 30 })}` },
    })
    const response = await withSessionScope(request, async () => {
      expect(request.url).toBe(address)
      expect(new Headers(prepareApiRequest(api, {}).init.headers).has('cookie')).toBe(false)
      return new Response(readSsrUserId() ?? 'anonymous')
    })
    expect(await response.text()).toBe('anonymous')
    expect(response.status).toBe(200)
    expect(response.headers.has('location')).toBe(false)
    expect(response.headers.get('cache-control')).toBe('no-store')
    expect(verify).not.toHaveBeenCalled()
  })
})
