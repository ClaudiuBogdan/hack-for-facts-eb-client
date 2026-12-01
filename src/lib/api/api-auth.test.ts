import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/auth', () => ({ getAuthToken: vi.fn() }))
vi.mock('@/config/env', () => ({ getApiBaseUrl: vi.fn(() => 'https://api.example.com') }))

import { getApiBaseUrl } from '@/config/env'
import { getAuthToken } from '@/lib/auth'
import { apiFetch, firstPartyToken, isFirstPartyApiUrl, withApiAuth } from './api-auth'
import { ApiAuthRequiredError } from './auth-required'

describe('isFirstPartyApiUrl', () => {
  beforeEach(() => vi.mocked(getApiBaseUrl).mockReturnValue('https://api.example.com'))

  it('takes the configured API origin and this app’s own /api/ routes', () => {
    expect(isFirstPartyApiUrl('https://api.example.com/api/v1/graphql')).toBe(true)
    expect(isFirstPartyApiUrl('https://api.example.com/graphql')).toBe(true)
    expect(isFirstPartyApiUrl(`${window.location.origin}/api/pnrr/overview?page=2`)).toBe(true)
    expect(isFirstPartyApiUrl('/api/pnrr/overview')).toBe(true)
  })

  it('refuses any other origin and this app’s pages', () => {
    expect(isFirstPartyApiUrl('https://evil.example.org/api/v1/graphql')).toBe(false)
    expect(isFirstPartyApiUrl('https://api.example.com.evil.org/x')).toBe(false)
    expect(isFirstPartyApiUrl(`${window.location.origin}/companies/123`)).toBe(false)
    expect(isFirstPartyApiUrl('http://statistici.insse.ro/tempoins/index.jsp')).toBe(false)
  })

  it('reads a proxied API (empty base URL) as this origin', () => {
    vi.mocked(getApiBaseUrl).mockReturnValue('')
    expect(isFirstPartyApiUrl('/api/v1/graphql')).toBe(true)
  })
})

describe('withApiAuth and firstPartyToken', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(getApiBaseUrl).mockReturnValue('https://api.example.com')
  })

  it('adds the bearer and no-store for a signed-in visitor, keeping the caller’s headers', async () => {
    vi.mocked(getAuthToken).mockResolvedValue('tok')
    const init = await withApiAuth('https://api.example.com/api/v1/legal/analytics/acts', { headers: { accept: 'application/json' } })
    const headers = new Headers(init.headers)
    expect(headers.get('Authorization')).toBe('Bearer tok')
    expect(headers.get('accept')).toBe('application/json')
    expect(init.cache).toBe('no-store')
  })

  it('leaves the request as it was for a signed-out visitor', async () => {
    vi.mocked(getAuthToken).mockResolvedValue(null)
    const original = { headers: { accept: 'application/json' } }
    expect(await withApiAuth('https://api.example.com/x', original)).toBe(original)
  })

  it('never asks for a token for another origin', async () => {
    vi.mocked(getAuthToken).mockResolvedValue('tok')
    expect(await firstPartyToken('https://elsewhere.example.org/x')).toBeNull()
    expect(getAuthToken).not.toHaveBeenCalled()
  })

  it('goes out anonymous when the token cannot be read', async () => {
    vi.mocked(getAuthToken).mockRejectedValue(new Error('clerk down'))
    expect(await firstPartyToken('https://api.example.com/x')).toBeNull()
  })
})

describe('apiFetch', () => {
  const fetchMock = vi.fn()

  beforeEach(() => {
    vi.clearAllMocks()
    vi.stubGlobal('fetch', fetchMock)
    vi.mocked(getApiBaseUrl).mockReturnValue('https://api.example.com')
    vi.mocked(getAuthToken).mockResolvedValue(null)
  })

  it('raises the paging refusal as ApiAuthRequiredError', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ error: { code: 'AUTH_REQUIRED' } }), { status: 401 }))
    await expect(apiFetch('https://api.example.com/api/v1/legal/analytics/acts?cursor=x')).rejects.toBeInstanceOf(ApiAuthRequiredError)
  })

  it('passes any other answer through, a plain 401 included', async () => {
    fetchMock.mockResolvedValueOnce(new Response('{}', { status: 401 }))
    expect((await apiFetch('https://api.example.com/x')).status).toBe(401)
    fetchMock.mockResolvedValueOnce(new Response('{"rows":[]}', { status: 200 }))
    expect((await apiFetch('https://api.example.com/x')).status).toBe(200)
  })
})
