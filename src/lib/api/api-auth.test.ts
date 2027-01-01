import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/config/env', () => ({ getApiBaseUrl: () => 'https://api.example.com' }))

import { apiFetch } from './api-auth'
import { authStore, resetAuthStoreForTests } from '@/lib/auth/auth-store'
import { createDeferredPromise } from '@/test/helpers'
import { ApiAuthRequiredError, ApiAuthUnavailableError } from './auth-required'
import { configureBrowserApi, fetchApi, prepareApiRequest, resolveApiRequest } from './request-credentials'

describe('first-party API requests', () => {
  beforeEach(() => {
    resetAuthStoreForTests()
    configureBrowserApi({ localProxy: true, getBearer: async () => 'token' })
  })

  afterEach(() => vi.unstubAllGlobals())

  it('routes local requests through the proxy while leaving caller headers intact', () => {
    const headers = { accept: 'application/json' }
    expect(prepareApiRequest('https://api.example.com/api/v1/legal/analytics/acts?offset=50', { headers })).toEqual({
      url: '/backend/api/v1/legal/analytics/acts?offset=50',
      init: { headers, credentials: 'same-origin', redirect: 'error' },
    })
  })

  it('signs the NGO finder’s file, and no other NGO address', async () => {
    const file = await resolveApiRequest('https://api.example.com/api/v1/ngos/finder/export', { method: 'POST' }, true)
    expect(new Headers(file.init.headers).get('authorization')).toBe('Bearer token')
    const other = await resolveApiRequest('https://api.example.com/api/v1/ngos/finder/export/all', {}, true)
    expect(new Headers(other.init.headers).has('authorization')).toBe(false)
  })

  it('never resolves a bearer for an unrelated origin or a public request', async () => {
    const getBearer = vi.fn(async () => 'token')
    const waitForClerk = vi.fn(async () => false)
    configureBrowserApi({ getBearer, waitForClerk })
    const external = await resolveApiRequest('https://other.example.com/api/v1/graphql', { credentials: 'include' }, true)
    expect(external.init.credentials).toBe('omit')
    const publicPage = await resolveApiRequest('https://api.example.com/api/v1/legal/analytics/acts', {})
    expect(publicPage.init.credentials).toBe('omit')
    expect(new Headers(publicPage.init.headers).has('authorization')).toBe(false)
    expect(getBearer).not.toHaveBeenCalled()
    expect(waitForClerk).not.toHaveBeenCalled()
  })

  it.each([
    ['https://api.example.com/api/v1/agent/chat', 'https://api.example.com/api/v1/agent/chat', 'omit'],
    ['https://api.example.com/api/v1/graphql', '/api/v1/graphql', 'same-origin'],
    ['/api/pnrr/overview', '/api/pnrr/overview', 'same-origin'],
  ])('attaches a bearer for a gated request to %s', async (url, target, credentials) => {
    configureBrowserApi({ getBearer: async () => 'token' })
    const request = await resolveApiRequest(url, {}, true)
    expect(request.url).toBe(target)
    expect(request.init.credentials).toBe(credentials)
    expect(new Headers(request.init.headers).get('authorization')).toBe('Bearer token')
  })

  it('keeps SSR public even with a browser token provider and an incoming Cookie header', async () => {
    const getBearer = vi.fn(async () => 'token')
    configureBrowserApi({ getBearer })
    vi.stubGlobal('window', undefined)
    const request = await resolveApiRequest('https://api.example.com/api/v1/graphql', { headers: { cookie: 'session=private' } }, true)
    expect(request.init.credentials).toBe('omit')
    expect(new Headers(request.init.headers).has('cookie')).toBe(false)
    expect(new Headers(request.init.headers).has('authorization')).toBe(false)
    expect(getBearer).not.toHaveBeenCalled()
  })

  it('preserves explicit authorization without waiting for Clerk', async () => {
    const waitForClerk = vi.fn()
    configureBrowserApi({ waitForClerk, getBearer: vi.fn() })
    const request = await resolveApiRequest('https://api.example.com/api/v1/agent/chat', {
      headers: { authorization: 'Bearer supplied' },
    }, { required: true })
    expect(new Headers(request.init.headers).get('authorization')).toBe('Bearer supplied')
    expect(request.init.credentials).toBe('omit')
    expect(waitForClerk).not.toHaveBeenCalled()
  })

  it.each(['anonymous', 'unavailable'] as const)('fails private writes before fetch when identity is %s', async (state) => {
    if (state === 'anonymous') authStore.publishAnonymous()
    configureBrowserApi({ getBearer: async () => null, waitForClerk: async () => false })
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    await expect(fetchApi('https://api.example.com/api/v1/notifications', { method: 'POST' }, { required: true })).rejects.toBeInstanceOf(
      state === 'anonymous' ? ApiAuthRequiredError : ApiAuthUnavailableError,
    )
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('never sends a pending private write with the next account’s bearer token', async () => {
    const token = createDeferredPromise<string>()
    const getBearer = vi.fn(() => token.promise)
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    configureBrowserApi({ getBearer })
    authStore.publishClerk({ isLoaded: true, isSignedIn: true, user: { id: 'alice' } }, { signOut: async () => undefined })
    const owner = authStore.getOwner()
    if (!owner) throw new Error('Alice must have a session')
    const pending = fetchApi('https://api.example.com/api/v1/notifications', { method: 'POST' }, { required: true, owner })
    expect(getBearer).toHaveBeenCalledTimes(1)
    authStore.publishClerk({ isLoaded: true, isSignedIn: true, user: { id: 'bob' } }, { signOut: async () => undefined })
    token.resolve('bob-token')
    await expect(pending).rejects.toBeInstanceOf(ApiAuthRequiredError)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('starts the first REST page immediately and waits for Clerk on a gated continuation', async () => {
    const ready = createDeferredPromise<boolean>()
    const waitForClerk = vi.fn(() => ready.promise)
    configureBrowserApi({ getBearer: async () => 'token', waitForClerk })
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(new Response())
    vi.stubGlobal('fetch', fetchMock)
    const endpoint = 'https://api.example.com/api/v1/legal/analytics/acts'
    await apiFetch(endpoint)
    expect(waitForClerk).not.toHaveBeenCalled()
    const continuation = apiFetch(endpoint + '?cursor=next', {}, true)
    expect(fetchMock).toHaveBeenCalledOnce()
    ready.resolve(true)
    await continuation
    expect(new Headers(fetchMock.mock.calls[1]?.[1]?.headers).get('authorization')).toBe('Bearer token')
  })

  it.each(['/advanced-map-analytics/maps', '/advanced-map-datasets/json', '/admin/campaigns/funky/notifications'])(
    'binds %s and cancels its response when the document changes account', async (path) => {
      authStore.publishClerk({ isLoaded: true, isSignedIn: true, user: { id: 'alice' } }, { signOut: async () => undefined })
      const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(new Response())
      vi.stubGlobal('fetch', fetchMock)
      const endpoint = 'https://api.example.com/api/v1' + path
      await fetchApi(endpoint, { method: 'POST' })
      const init = fetchMock.mock.calls[0]?.[1]
      expect(new Headers(init?.headers).get('authorization')).toBe('Bearer token')
      expect(new Headers(init?.headers).has('X-Expected-User-Id')).toBe(false)
      expect(init?.signal?.aborted).toBe(false)
      authStore.publishClerk({ isLoaded: true, isSignedIn: true, user: { id: 'bob' } }, { signOut: async () => undefined })
      expect(init?.signal?.aborted).toBe(true)
      await expect(fetchApi(endpoint, { method: 'POST' })).rejects.toBeInstanceOf(ApiAuthRequiredError)
      expect(fetchMock).toHaveBeenCalledOnce()
    },
  )

  it.each(['advanced-map-analytics', 'advanced-map-datasets'])('allows public %s reads without an account', async (feature) => {
    const getBearer = vi.fn()
    configureBrowserApi({ getBearer })
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(new Response())
    vi.stubGlobal('fetch', fetchMock)
    await fetchApi(`https://api.example.com/api/v1/${feature}/public/123`)
    const init = fetchMock.mock.calls[0]?.[1]
    expect(init?.credentials).toBe('omit')
    expect(new Headers(init?.headers).has('authorization')).toBe(false)
    expect(getBearer).not.toHaveBeenCalled()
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
