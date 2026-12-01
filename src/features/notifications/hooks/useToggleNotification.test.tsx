import { useSyncExternalStore, type ReactNode } from 'react'
import { QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { toast } from 'sonner'
import { createTestQueryClient } from '@/test/test-utils'
import { createDeferredPromise } from '@/test/helpers'
import { ApiAuthRequiredError } from '@/lib/api/auth-required'
import { enableBrowserSessionProxy } from '@/lib/api/request-credentials'
import { authStore, resetAuthStoreForTests } from '@/lib/auth/auth-store'
import type { Notification } from '../types'
import { notificationKeys } from './notification-keys'
import { useToggleNotification } from './useToggleNotification'

vi.mock('@/config/env', () => ({ getApiBaseUrl: () => window.location.origin }))
vi.mock('@/lib/auth', () => ({
  useAuthOwner: () => useSyncExternalStore(authStore.subscribe, authStore.getOwner),
}))
vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }))

const entityCui = '12345678'
const notificationType = 'newsletter_entity_monthly'
const unsubscribe = { entityCui, notificationType, isActive: false } as const
const fetchMock = vi.fn<typeof fetch>()

function notification(userId: string): Notification {
  return {
    id: 'notif-' + userId, userId, entityCui, notificationType, isActive: true,
    campaignKey: null, config: null, hash: 'hash',
    createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z',
  }
}

function signIn(id: string) {
  authStore.publishClerk({ isLoaded: true, isSignedIn: true, user: { id } }, { signOut: async () => undefined })
}

function renderToggle() {
  const client = createTestQueryClient()
  client.setQueryDefaults(['notifications'], { gcTime: Infinity })
  function Wrapper({ children }: { readonly children: ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>
  }
  return { client, ...renderHook(() => useToggleNotification(), { wrapper: Wrapper }) }
}

beforeEach(() => {
  resetAuthStoreForTests()
  vi.clearAllMocks()
  fetchMock.mockReset()
  vi.stubGlobal('fetch', fetchMock)
  enableBrowserSessionProxy({ waitForSession: async () => 'ready' })
  signIn('alice')
})

afterEach(() => vi.unstubAllGlobals())

describe('useToggleNotification', () => {
  it('deactivates directly when notificationId is provided', async () => {
    fetchMock.mockResolvedValueOnce(Response.json({ data: notification('alice') }))
    const { result } = renderToggle()
    await act(async () => {
      await result.current.mutateAsync({ ...unsubscribe, notificationId: 'notif-direct' })
    })
    expect(fetchMock).toHaveBeenCalledExactlyOnceWith(
      expect.stringMatching(/\/notifications\/notif-direct$/u),
      expect.objectContaining({ method: 'PATCH', credentials: 'same-origin', body: JSON.stringify({ isActive: false }) }),
    )
  })

  it('loads the entity notifications to find the ID when it is missing', async () => {
    fetchMock.mockResolvedValueOnce(Response.json({ data: [notification('alice')] }))
      .mockResolvedValueOnce(Response.json({ data: notification('alice') }))
    const { result } = renderToggle()
    await act(async () => { await result.current.mutateAsync(unsubscribe) })
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(fetchMock).toHaveBeenNthCalledWith(1, expect.stringMatching(/\/notifications\/entity\/12345678$/u), expect.anything())
    expect(fetchMock).toHaveBeenNthCalledWith(2, expect.stringMatching(/\/notifications\/notif-alice$/u), expect.objectContaining({ method: 'PATCH' }))
  })

  it('never sends the follow-up write when the account changes during the lookup', async () => {
    const lookup = createDeferredPromise<Response>()
    fetchMock.mockReturnValueOnce(lookup.promise)
    const { result } = renderToggle()
    const pending = result.current.mutateAsync(unsubscribe)
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1))
    act(() => signIn('bob'))
    await act(async () => {
      lookup.resolve(Response.json({ data: [notification('alice')] }))
      await expect(pending).rejects.toBeInstanceOf(ApiAuthRequiredError)
    })
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(toast.error).not.toHaveBeenCalled()
  })

  it.each([true, false])('isolates a late notification response after switching accounts (success=%s)', async (success) => {
    const response = createDeferredPromise<Response>()
    fetchMock.mockReturnValueOnce(response.promise)
    const { client, result } = renderToggle()
    const alice = notificationKeys(authStore.getOwner())
    client.setQueryData(alice.entity(entityCui), [notification('alice')])
    const pending = result.current.mutateAsync({ ...unsubscribe, notificationId: 'notif-alice' })
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1))
    expect(client.getQueryData(alice.entity(entityCui))).toEqual([{ ...notification('alice'), isActive: false }])

    act(() => signIn('bob'))
    client.removeQueries({ queryKey: alice.scope })
    const bob = notificationKeys(authStore.getOwner())
    client.setQueryData(bob.entity(entityCui), [notification('bob')])
    client.setQueryData(bob.all, [notification('bob')])

    await act(async () => {
      if (success) {
        response.resolve(Response.json({ data: { ...notification('alice'), isActive: false } }))
        await pending
      } else {
        response.reject(new Error('offline'))
        await expect(pending).rejects.toThrow('offline')
      }
    })
    expect(client.getQueryData(alice.entity(entityCui))).toBeUndefined()
    for (const key of [bob.all, bob.entity(entityCui)]) {
      expect(client.getQueryData(key)).toEqual([notification('bob')])
      expect(client.getQueryState(key)?.isInvalidated).toBe(false)
    }
    expect(toast.error).not.toHaveBeenCalled()
    expect(toast.success).not.toHaveBeenCalled()
  })
})
