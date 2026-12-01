import { QueryClient, QueryObserver } from '@tanstack/react-query'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiAuthRequiredError, ApiAuthUnavailableError } from '@/lib/api/auth-required'
import { AUTH_SCOPED_META, applyAuthScopeChange, authScopeOf, installAuthScopeSync, notifyAuthCookieRenewed, onAuthScopeChange } from './auth-scope'
import { ANONYMOUS_AUTH_VALUE, LOADING_AUTH_VALUE, authStore, resetAuthStoreForTests, type AuthContextValue } from './auth-store'

const user = (id: string): AuthContextValue => ({ isEnabled: true, isLoaded: true, isSignedIn: true, user: { id }, signOut: () => Promise.resolve() })

async function clientWith() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } })
  client.setQueryData(['open-first-page'], 'page one')
  await client.prefetchQuery({ queryKey: ['gated-later-page'], queryFn: () => 'page three', meta: AUTH_SCOPED_META })
  return client
}

afterEach(() => resetAuthStoreForTests())

describe('authScopeOf', () => {
  it('names the identity, never a token', () => {
    expect(authScopeOf(LOADING_AUTH_VALUE)).toBe('pending')
    expect(authScopeOf(ANONYMOUS_AUTH_VALUE)).toBe('anonymous')
    expect(authScopeOf(user('u1'))).toBe('user:u1')
    expect(authScopeOf({ ...ANONYMOUS_AUTH_VALUE, isEnabled: false, isLoaded: false })).toBe('anonymous')
  })
})

describe('applyAuthScopeChange', () => {
  it.each(['pending', 'same user, new session'] as const)('starts a new document when a signed-in session becomes %s', async (scenario) => {
    const client = await clientWith()
    const reload = vi.fn()
    const handle = { signOut: async () => undefined }
    const session = { isLoaded: true, isSignedIn: true, user: { id: 'alice' }, sessionId: 'old' }
    authStore.publishClerk(session, handle)
    const stop = installAuthScopeSync(client, { reload })
    if (scenario === 'pending') authStore.publishClerk({ isLoaded: false, isSignedIn: false, user: null }, handle)
    else authStore.publishClerk({ ...session, sessionId: 'new' }, handle)
    expect(authStore.isReplacingSession()).toBe(true)
    expect(reload).toHaveBeenCalledOnce()
    expect(client.getQueryCache().getAll()).toHaveLength(0)
    authStore.publishClerk({ ...session, sessionId: 'new' }, handle)
    expect(reload).toHaveBeenCalledOnce()
    stop()
  })

  it('on sign-out clears every answer, tells module caches and starts the page over', async () => {
    const client = await clientWith()
    const heard = vi.fn()
    const reload = vi.fn()
    const stop = onAuthScopeChange(heard)
    await applyAuthScopeChange(client, 'user:u1', 'anonymous', { reload })
    stop()
    expect(client.getQueryData(['gated-later-page'])).toBeUndefined()
    expect(client.getQueryData(['open-first-page'])).toBeUndefined()
    expect(heard).toHaveBeenCalledWith('anonymous')
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('on sign-in keeps the page, reads nothing twice and never starts it over', async () => {
    const client = await clientWith()
    const reload = vi.fn()
    const read = vi.fn(() => Promise.resolve('page three, signed in'))
    const observer = new QueryObserver(client, { queryKey: ['gated-later-page'], queryFn: read, meta: AUTH_SCOPED_META })
    const stop = observer.subscribe(() => undefined)
    read.mockClear()
    await applyAuthScopeChange(client, 'anonymous', 'user:u1', { reload })
    await vi.waitFor(() => expect(client.getQueryData(['gated-later-page'])).toBe('page three, signed in'))
    stop()
    expect(read).toHaveBeenCalledTimes(1)
    expect(reload).not.toHaveBeenCalled()
  })

  it('on sign-in keeps open answers and drops the refusals and gated pages', async () => {
    const client = await clientWith()
    await client.prefetchQuery({ queryKey: ['refused'], queryFn: () => Promise.reject(new ApiAuthRequiredError()) })
    expect(client.getQueryState(['refused'])?.error).toBeInstanceOf(ApiAuthRequiredError)
    await applyAuthScopeChange(client, 'anonymous', 'user:u1')
    expect(client.getQueryData(['open-first-page'])).toBe('page one')
    expect(client.getQueryData(['gated-later-page'])).toBeUndefined()
    expect(client.getQueryState(['refused'])?.error ?? null).toBeNull()
  })

  it('cancels a read in flight, so its answer never lands under the new identity', async () => {
    const client = await clientWith()
    let aborted = false
    const reading = client.fetchQuery({
      queryKey: ['in-flight'],
      queryFn: ({ signal }) =>
        new Promise((resolve) => {
          signal.addEventListener('abort', () => {
            aborted = true
            resolve('late')
          })
        }),
    })
    await applyAuthScopeChange(client, 'user:u1', 'user:u2', { reload: vi.fn() })
    expect(aborted).toBe(true)
    await expect(reading).rejects.toThrow()
  })
})

describe('installAuthScopeSync', () => {
  it('retries a refusal after Clerk restores the browser session', async () => {
    const client = await clientWith()
    const read = vi.fn<() => Promise<string>>()
      .mockRejectedValueOnce(new ApiAuthRequiredError())
      .mockResolvedValueOnce('page three, signed in')
    const observer = new QueryObserver(client, { queryKey: ['resume-page'], queryFn: read })
    const unsubscribe = observer.subscribe(() => undefined)
    const stop = installAuthScopeSync(client)
    await vi.waitFor(() => expect(client.getQueryState(['resume-page'])?.error).toBeInstanceOf(ApiAuthRequiredError))
    authStore.publishClerk({ isLoaded: true, isSignedIn: true, user: { id: 'u1' } }, { signOut: () => Promise.resolve() })
    await vi.waitFor(() => expect(client.getQueryData(['resume-page'])).toBe('page three, signed in'))
    expect(client.getQueryData(['open-first-page'])).toBe('page one')
    unsubscribe()
    stop()
  })

  it('cancels a gated read still in flight even when it already holds earlier results', async () => {
    const client = await clientWith()
    client.setQueryData(['in-flight-gated'], 'earlier results')
    const interrupted = vi.fn()
    const read = vi.fn<(context: { signal: AbortSignal }) => Promise<string>>(() => Promise.resolve('restored page'))
    read.mockImplementationOnce(({ signal }) => new Promise((_resolve, reject) => {
      signal.addEventListener('abort', () => {
        interrupted()
        reject(new ApiAuthRequiredError())
      })
    }))
    const stop = installAuthScopeSync(client)
    const observer = new QueryObserver(client, {
      queryKey: ['in-flight-gated'], queryFn: read, meta: AUTH_SCOPED_META, refetchOnMount: 'always',
    })
    const unsubscribe = observer.subscribe(() => undefined)
    authStore.publishClerk({ isLoaded: true, isSignedIn: true, user: { id: 'u1' } }, { signOut: () => Promise.resolve() })
    await vi.waitFor(() => expect(client.getQueryData(['in-flight-gated'])).toBe('restored page'))
    expect(interrupted).toHaveBeenCalledTimes(1)
    unsubscribe()
    stop()
  })

  it.each([ApiAuthRequiredError, ApiAuthUnavailableError])('retries %p on cookie renewal only for the current identity', async (AuthError) => {
    const client = await clientWith()
    authStore.seedVerifiedSession('u1')
    const stop = installAuthScopeSync(client)
    const read = vi.fn<() => Promise<string>>()
      .mockRejectedValueOnce(new AuthError())
      .mockResolvedValueOnce('restored page')
    const observer = new QueryObserver(client, { queryKey: ['after-refresh'], queryFn: read })
    const unsubscribe = observer.subscribe(() => undefined)
    await vi.waitFor(() => expect(client.getQueryState(['after-refresh'])?.error).toBeInstanceOf(AuthError))
    notifyAuthCookieRenewed('u2')
    expect(read).toHaveBeenCalledTimes(1)
    notifyAuthCookieRenewed('u1')
    await vi.waitFor(() => expect(client.getQueryData(['after-refresh'])).toBe('restored page'))
    unsubscribe()
    stop()
  })
  it('keeps open answers at first resolution and acts on a change between known identities', async () => {
    const client = await clientWith()
    const stop = installAuthScopeSync(client)
    authStore.publishAnonymous()
    expect(client.getQueryData(['gated-later-page'])).toBe('page three')
    authStore.publishClerk({ isLoaded: true, isSignedIn: true, user: { id: 'u1' } }, { signOut: () => Promise.resolve() })
    await vi.waitFor(() => expect(client.getQueryData(['gated-later-page'])).toBeUndefined())
    stop()
  })
})
