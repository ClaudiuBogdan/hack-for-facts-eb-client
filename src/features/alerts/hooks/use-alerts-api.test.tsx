import { describe, expect, it, vi } from 'vitest'
import { QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { act, createTestQueryClient, renderHook, waitFor } from '@/test/test-utils'
import { createEmptyAlert } from '@/schemas/alerts'
import type { AuthOwner } from '@/lib/auth/auth-store'
import type { Notification } from '@/features/notifications/types'
import { useAlertsList, useSaveAlertMutation } from './useAlertsApi'

let owner: AuthOwner = { userId: 'one', generation: 1 }
const list = vi.fn<(owner: AuthOwner) => Promise<Notification[]>>()
const create = vi.fn()
const onSave = vi.fn()
vi.mock('@/lib/auth', () => ({ useAuthOwner: () => owner }))
vi.mock('@/lib/auth/auth-store', () => ({ authStore: { getOwner: () => owner } }))
vi.mock('@/features/notifications/api/notifications', () => ({
  getUserNotifications: (...args: [AuthOwner]) => list(...args),
  createNotification: (...args: unknown[]) => create(...args),
}))

describe('alerts after an account switch', () => {
  it('scopes the list and drops save completion from the previous account', async () => {
    const one = owner
    const saved: Notification = {
      id: 'saved',
      userId: one.userId,
      entityCui: null,
      isActive: true,
      notificationType: 'alert_series_static',
      config: { title: 'Private alert' },
      hash: 'test-alert',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    }
    list.mockResolvedValueOnce([saved]).mockResolvedValue([])
    let finish!: (value: typeof saved) => void
    create.mockReturnValue(new Promise<typeof saved>((resolve) => { finish = resolve }))
    const client = createTestQueryClient()
    const { result, rerender } = renderHook(() => ({ list: useAlertsList(), save: useSaveAlertMutation() }), {
      wrapper: ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
    })
    await waitFor(() => expect(result.current.list.data?.[0].title).toBe('Private alert'))
    act(() => result.current.save.mutate(createEmptyAlert(), { onSuccess: onSave }))
    await waitFor(() => expect(create).toHaveBeenCalledWith(expect.anything(), one))
    owner = { userId: 'two', generation: 2 }
    rerender()
    expect(result.current.list.data).toBeUndefined()
    await waitFor(() => expect(result.current.list.data).toEqual([]))
    await act(async () => { finish(saved) })
    expect(onSave).not.toHaveBeenCalled()
    expect(client.getQueryData(['alerts', 'two', 2, 'saved'])).toBeUndefined()
  })
})
