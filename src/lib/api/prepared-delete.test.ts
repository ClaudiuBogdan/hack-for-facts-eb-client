import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/config/env', () => ({ getApiBaseUrl: () => 'https://api.example.com' }))

import { authStore, resetAuthStoreForTests } from '@/lib/auth/auth-store'
import { ApiAuthRequiredError } from './auth-required'
import { prepareDelete } from './prepared-delete'
import { configureBrowserApi } from './request-credentials'

const URL_D1 = 'https://api.example.com/api/v1/advanced-map-datasets/d1'

class TestError extends Error {
  constructor(readonly status: number, readonly payload: unknown, readonly rawText: string) {
    super(`failed ${status}`)
  }
}

const toError = (status: number, payload: unknown, rawText: string) => new TestError(status, payload, rawText)

function signInAs(id: string) {
  authStore.publishClerk({ isLoaded: true, isSignedIn: true, user: { id } }, { signOut: async () => {} })
}

describe('prepareDelete', () => {
  beforeEach(() => {
    resetAuthStoreForTests()
    configureBrowserApi({ getBearer: async () => 'token' })
  })

  afterEach(() => {
    configureBrowserApi(undefined)
    resetAuthStoreForTests()
    vi.restoreAllMocks()
  })

  it('send() starts the DELETE in the same task, with keepalive, the bearer and no body', async () => {
    signInAs('u1')
    const prepared = await prepareDelete({ url: URL_D1, toError })
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{"ok":true}'))
    void prepared.send()
    expect(fetchSpy).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({ method: 'DELETE', keepalive: true }))
    const init = fetchSpy.mock.calls[0]?.[1]
    expect(new Headers(init?.headers).get('authorization')).toBe('Bearer token')
    expect(init?.body).toBeUndefined()
  })

  it('resolves the bearer at prepare time, not at send time', async () => {
    signInAs('u1')
    const getBearer = vi.fn(async () => 'token')
    configureBrowserApi({ getBearer })
    const prepared = await prepareDelete({ url: URL_D1, toError })
    expect(getBearer).toHaveBeenCalledTimes(1)
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{"ok":true}'))
    await prepared.send()
    expect(getBearer).toHaveBeenCalledTimes(1)
  })

  it('refuses to prepare when signed out', async () => {
    await expect(prepareDelete({ url: URL_D1, toError })).rejects.toBeInstanceOf(ApiAuthRequiredError)
  })

  it('refuses to prepare once another account replaced the document session', async () => {
    signInAs('u1')
    signInAs('u2')
    await expect(prepareDelete({ url: URL_D1, toError })).rejects.toBeInstanceOf(ApiAuthRequiredError)
  })

  it('never sends after the account changed between hold and send', async () => {
    signInAs('u1')
    const prepared = await prepareDelete({ url: URL_D1, toError })
    signInAs('u2')
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{"ok":true}'))
    await expect(prepared.send()).rejects.toBeInstanceOf(ApiAuthRequiredError)
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('turns a refusal into the caller error, with status, payload and raw text', async () => {
    signInAs('u1')
    const prepared = await prepareDelete({ url: URL_D1, toError })
    const body = '{"ok":false,"error":"DatasetInUseError","message":"in use"}'
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(body, { status: 400 }))
    const failure = await prepared.send().catch((error: unknown) => error)
    expect(failure).toBeInstanceOf(TestError)
    expect(failure).toMatchObject({ status: 400, payload: { ok: false, error: 'DatasetInUseError', message: 'in use' }, rawText: body })
  })

  it('passes a non-JSON refusal as a null payload', async () => {
    signInAs('u1')
    const prepared = await prepareDelete({ url: URL_D1, toError })
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('Bad gateway', { status: 502 }))
    await expect(prepared.send()).rejects.toMatchObject({ status: 502, payload: null, rawText: 'Bad gateway' })
  })

  it('on a 401 signs again once and sends with the new bearer', async () => {
    signInAs('u1')
    const getBearer = vi.fn<() => Promise<string | null>>().mockResolvedValueOnce('token-1').mockResolvedValueOnce('token-2')
    configureBrowserApi({ getBearer })
    const prepared = await prepareDelete({ url: URL_D1, toError })
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response('{"ok":false,"error":"UnauthorizedError"}', { status: 401 }))
      .mockResolvedValueOnce(new Response('{"ok":true}'))
    await prepared.send()
    expect(fetchSpy).toHaveBeenCalledTimes(2)
    expect(new Headers(fetchSpy.mock.calls[0]?.[1]?.headers).get('authorization')).toBe('Bearer token-1')
    expect(fetchSpy.mock.calls[1]?.[1]).toMatchObject({ method: 'DELETE', keepalive: true })
    expect(new Headers(fetchSpy.mock.calls[1]?.[1]?.headers).get('authorization')).toBe('Bearer token-2')
  })

  it('rejects a second 401 through toError after exactly two fetches', async () => {
    signInAs('u1')
    const prepared = await prepareDelete({ url: URL_D1, toError })
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response('', { status: 401 }))
      .mockResolvedValueOnce(new Response('{"ok":false}', { status: 401 }))
      .mockResolvedValue(new Response('{"ok":true}'))
    await expect(prepared.send()).rejects.toMatchObject({ status: 401, payload: { ok: false } })
    expect(fetchSpy).toHaveBeenCalledTimes(2)
  })

  it('treats the paging refusal 401 the same way', async () => {
    signInAs('u1')
    const prepared = await prepareDelete({ url: URL_D1, toError })
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response('{"code":"AUTH_REQUIRED"}', { status: 401 }))
      .mockResolvedValueOnce(new Response('{"ok":true}'))
    await prepared.send()
    expect(fetchSpy).toHaveBeenCalledTimes(2)
  })

  it('sends nothing more when the account changed before the retry', async () => {
    signInAs('u1')
    const prepared = await prepareDelete({ url: URL_D1, toError })
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => {
      signInAs('u2')
      return new Response('', { status: 401 })
    })
    await expect(prepared.send()).rejects.toBeInstanceOf(ApiAuthRequiredError)
    expect(fetchSpy).toHaveBeenCalledTimes(1)
  })

  it('resolves on a 404: the item is already gone', async () => {
    signInAs('u1')
    const prepared = await prepareDelete({ url: URL_D1, toError })
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{"ok":false,"error":"NotFoundError"}', { status: 404 }))
    await expect(prepared.send()).resolves.toBeUndefined()
    expect(fetchSpy).toHaveBeenCalledTimes(1)
  })

  it('rejects with the very error a failed fetch gives', async () => {
    signInAs('u1')
    const prepared = await prepareDelete({ url: URL_D1, toError })
    const failure = new TypeError('Failed to fetch')
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(failure)
    await expect(prepared.send()).rejects.toBe(failure)
  })

  it('sends once when send() is called twice', async () => {
    signInAs('u1')
    const prepared = await prepareDelete({ url: URL_D1, toError })
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(null, { status: 204 }))
    const first = prepared.send()
    const second = prepared.send()
    await Promise.all([first, second])
    expect(fetchSpy).toHaveBeenCalledTimes(1)
  })
})
