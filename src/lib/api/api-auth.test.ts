import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/config/env', () => ({ getApiBaseUrl: () => 'https://api.example.com' }))

import { apiFetch } from './api-auth'
import { authStore, resetAuthStoreForTests } from '@/lib/auth/auth-store'
import { createDeferredPromise } from '@/test/helpers'
import { ApiAuthRequiredError, ApiAuthUnavailableError } from './auth-required'
import { enableBrowserSessionProxy, fetchApi, prepareApiRequest, resolveApiRequest } from './request-credentials'

describe('first-party API requests', () => {
  beforeEach(() => {
    resetAuthStoreForTests()
    enableBrowserSessionProxy({ localProxy: true, waitForSession: async () => 'ready' })
  })

  afterEach(() => vi.unstubAllGlobals())

  it('uses the browser cookie and keeps caller headers', () => {
    const headers = { accept: 'application/json' }
    expect(prepareApiRequest('https://api.example.com/api/v1/legal/analytics/acts?offset=50', { headers })).toEqual({
      url: '/backend/api/v1/legal/analytics/acts?offset=50',
      browserAuth: 'cookie',
      init: { headers, credentials: 'same-origin', cache: 'no-store', redirect: 'error' },
    })
  })

  it('leaves other origins untouched and lets public requests omit the cookie', () => {
    const init = {}
    expect(prepareApiRequest('https://other.example.com/api/v1/graphql', init)).toEqual({
      url: 'https://other.example.com/api/v1/graphql', init,
    })
    expect(prepareApiRequest('https://api.example.com/graphql', init, false)).toMatchObject({
      url: '/backend/graphql', init: { credentials: 'omit' },
    })
  })

  it('keeps bearer auth on a separately hosted REST API and uses cookies for GraphQL', async () => {
    const getBearer = vi.fn(async () => 'token')
    enableBrowserSessionProxy({ getBearer, waitForSession: async () => 'ready' })
    const rest = await resolveApiRequest('https://api.example.com/api/v1/agent/chat', { method: 'POST' })
    expect(rest.url).toBe('https://api.example.com/api/v1/agent/chat')
    expect(new Headers(rest.init.headers).get('authorization')).toBe('Bearer token')
    const graphql = await resolveApiRequest('https://api.example.com/api/v1/graphql', { method: 'POST' })
    expect(graphql.url).toBe('/api/v1/graphql')
    expect(graphql.init.credentials).toBe('same-origin')
    expect(getBearer).toHaveBeenCalledOnce()
  })

  it.each(['anonymous', 'unavailable'] as const)('fails private writes before fetch when the cookie state is %s', async (state) => {
    enableBrowserSessionProxy({ localProxy: true, waitForSession: async () => state })
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    const endpoint = 'https://api.example.com/api/v1/notifications'
    await expect(fetchApi(endpoint, { method: 'POST' }, { required: true })).rejects.toBeInstanceOf(
      state === 'anonymous' ? ApiAuthRequiredError : ApiAuthUnavailableError,
    )
    expect(fetchMock).not.toHaveBeenCalled()
    const optional = await resolveApiRequest(endpoint, {})
    expect(optional.init.credentials).toBe('omit')
    expect(Boolean(optional.credentialUnavailable)).toBe(state === 'unavailable')
  })

  it('never sends a pending private write with the next account’s bearer token', async () => {
    const token = createDeferredPromise<string>()
    const getBearer = vi.fn(() => token.promise)
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    enableBrowserSessionProxy({ getBearer })
    authStore.seedVerifiedSession('alice')
    const owner = authStore.getOwner()
    if (!owner) throw new Error('Alice must have a session')
    const pending = fetchApi('https://api.example.com/api/v1/notifications', { method: 'POST' }, { required: true, owner })
    expect(getBearer).toHaveBeenCalledTimes(1)
    authStore.publishClerk({ isLoaded: true, isSignedIn: true, user: { id: 'bob' } }, { signOut: async () => undefined })
    token.resolve('bob-token')
    await expect(pending).rejects.toBeInstanceOf(ApiAuthRequiredError)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('preserves a temporary cookie outage when a public fallback request reaches a gated REST page', async () => {
    enableBrowserSessionProxy({ localProxy: true, waitForSession: async () => 'unavailable' })
    const fetchMock = vi.fn().mockResolvedValueOnce(Response.json({ firstPage: true }))
      .mockResolvedValueOnce(Response.json({ error: { code: 'AUTH_REQUIRED' } }, { status: 401 }))
    vi.stubGlobal('fetch', fetchMock)
    const endpoint = 'https://api.example.com/api/v1/legal/analytics/acts'
    await expect((await apiFetch(endpoint)).json()).resolves.toEqual({ firstPage: true })
    await expect(apiFetch(endpoint + '?offset=50')).rejects.toBeInstanceOf(ApiAuthUnavailableError)
    expect(fetchMock.mock.calls.map(([, init]) => init.credentials)).toEqual(['omit', 'omit'])
  })

  it.each(['/advanced-map-analytics/maps', '/advanced-map-datasets/json', '/admin/campaigns/funky/notifications'])(
    'binds %s and cancels its response when the document changes account', async (path) => {
      authStore.seedVerifiedSession('alice')
      const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(new Response())
      vi.stubGlobal('fetch', fetchMock)
      const endpoint = 'https://api.example.com/api/v1' + path
      await fetchApi(endpoint, { method: 'POST' })
      const init = fetchMock.mock.calls[0]?.[1]
      expect(new Headers(init?.headers).get('X-Expected-User-Id')).toBe('alice')
      expect(init?.signal?.aborted).toBe(false)
      authStore.publishClerk({ isLoaded: true, isSignedIn: true, user: { id: 'bob' } }, { signOut: async () => undefined })
      expect(init?.signal?.aborted).toBe(true)
      await expect(fetchApi(endpoint, { method: 'POST' })).rejects.toBeInstanceOf(ApiAuthRequiredError)
      expect(fetchMock).toHaveBeenCalledOnce()
    },
  )

  it.each(['advanced-map-analytics', 'advanced-map-datasets'])('allows public %s reads without an account', async (feature) => {
    enableBrowserSessionProxy({ localProxy: true, waitForSession: async () => 'anonymous' })
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(new Response())
    vi.stubGlobal('fetch', fetchMock)
    await fetchApi(`https://api.example.com/api/v1/${feature}/public/123`)
    const init = fetchMock.mock.calls[0]?.[1]
    expect(init?.credentials).toBe('omit')
    expect(new Headers(init?.headers).has('X-Expected-User-Id')).toBe(false)
  })

  it('raises the paging refusal as ApiAuthRequiredError and passes other responses through', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(Response.json({ error: { code: 'AUTH_REQUIRED' } }, { status: 401 }))
      .mockResolvedValueOnce(Response.json({}, { status: 401 }))
    vi.stubGlobal('fetch', fetchMock)
    const url = 'https://api.example.com/api/v1/legal/analytics/acts'
    await expect(apiFetch(url)).rejects.toBeInstanceOf(ApiAuthRequiredError)
    expect((await apiFetch(url)).status).toBe(401)
  })
})
