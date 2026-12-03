import { describe, expect, it, vi } from 'vitest'
import { QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { act, createTestQueryClient, renderHook, waitFor } from '@/test/test-utils'
import type { AuthOwner } from '@/lib/auth/auth-store'
import type { Notification } from '@/features/notifications/types'
import type { Alert } from '@/schemas/alerts'
import { mapNotificationToAlert, useSaveAlertMutation, useToggleAlertMutation } from './useAlertsApi'
import { withTransferExclusion } from '@/lib/transfer-exclusion'

const owner: AuthOwner = { userId: 'one', generation: 1 }
const update = vi.fn()
const stored: Notification = {
  id: 'n1',
  userId: 'one',
  entityCui: null,
  isActive: false,
  notificationType: 'alert_series_analytics',
  config: { id: 'a1', title: 'Alert', conditions: [], filter: { account_category: 'ch' } },
  hash: 'h',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
}
vi.mock('@/lib/auth', () => ({ useAuthOwner: () => owner }))
vi.mock('@/lib/auth/auth-store', () => ({ authStore: { getOwner: () => owner } }))
vi.mock('@/features/notifications/api/notifications', () => ({
  getUserNotifications: () => Promise.resolve([stored]),
  createNotification: vi.fn(),
  deleteNotification: vi.fn(),
  updateNotification: (...args: unknown[]) => update(...args),
}))

const edited = {
  id: 'a1',
  title: 'Alert',
  conditions: [],
  isActive: false,
  seriesType: 'analytics',
  filter: { account_category: 'ch', exclude_transfers: true, exclude: { economic_prefixes: ['51.01'] } },
} as unknown as Alert

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={createTestQueryClient()}>{children}</QueryClientProvider>
)

describe('alert saves (BUD-1WE7)', () => {
  it('the editor saves a paused alert with its edited filter, the option as set', async () => {
    update.mockReset().mockResolvedValue(stored)
    const { result } = renderHook(() => useSaveAlertMutation(), { wrapper })
    act(() => result.current.mutate(edited))
    await waitFor(() => expect(update).toHaveBeenCalled())
    const [id, patch] = update.mock.calls[0] as [string, { isActive: boolean; config: { filter: unknown } }]
    expect(id).toBe('n1')
    expect(patch.isActive).toBe(false)
    expect(patch.config.filter).toEqual(edited.filter)

    // Reopen what the save sent: the option is as saved, and Include keeps the manual 51.01.
    const reopened = mapNotificationToAlert({ ...stored, config: patch.config as unknown as Record<string, unknown> })
    expect(reopened.filter?.exclude_transfers).toBe(true)
    expect(withTransferExclusion(reopened.filter!, false)).toEqual({
      account_category: 'ch',
      exclude: { economic_prefixes: ['51.01'] },
    })
  })

  it('the list switch changes only the active state, never the stored config', async () => {
    update.mockReset().mockResolvedValue(stored)
    const { result } = renderHook(() => useToggleAlertMutation(), { wrapper })
    act(() => result.current.mutate({ ...edited, isActive: true }))
    await waitFor(() => expect(update).toHaveBeenCalled())
    expect(update.mock.calls[0]![1]).toEqual({ isActive: true })
  })
})
