import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/config/env', () => ({ getApiBaseUrl: () => 'https://api.example.com' }))

import { apiFetch } from './api-auth'
import { ApiAuthRequiredError } from './auth-required'
import { enableBrowserSessionProxy, prepareApiRequest, resolveApiRequest } from './request-credentials'

describe('first-party API requests', () => {
  beforeEach(() => enableBrowserSessionProxy({ localProxy: true }))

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
    enableBrowserSessionProxy({ getBearer })
    const rest = await resolveApiRequest('https://api.example.com/api/v1/agent/chat', { method: 'POST' })
    expect(rest.url).toBe('https://api.example.com/api/v1/agent/chat')
    expect(new Headers(rest.init.headers).get('authorization')).toBe('Bearer token')
    const graphql = await resolveApiRequest('https://api.example.com/api/v1/graphql', { method: 'POST' })
    expect(graphql.url).toBe('/api/v1/graphql')
    expect(graphql.init.credentials).toBe('same-origin')
    expect(getBearer).toHaveBeenCalledOnce()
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
