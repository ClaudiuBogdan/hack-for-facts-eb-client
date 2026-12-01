import type { ReactNode } from 'react'
import { QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { createTestQueryClient } from '@/test/test-utils'

const fetchProcurementHomeRecentDirect = vi.fn(async () => [])
const fetchProcurementHomeAwards = vi.fn(async () => ({ rows: [], newestFirst: false, unavailable: false }))
vi.mock('../api/procurement-home-api', () => ({
  fetchProcurementHomeNational: vi.fn(),
  fetchProcurementHomeCategories: vi.fn(),
  fetchProcurementHomeRecentDirect: (...args: unknown[]) => fetchProcurementHomeRecentDirect(...(args as [])),
  fetchProcurementHomeAwards: (...args: unknown[]) => fetchProcurementHomeAwards(...(args as [])),
}))

const { useProcurementHomeAwards, useProcurementHomeRecentAwards, useProcurementHomeRecentDirect } = await import('./use-procurement-home')

const wrapper = ({ children }: { readonly children: ReactNode }) => <QueryClientProvider client={createTestQueryClient()}>{children}</QueryClientProvider>

describe('the newest records', () => {
  it('has no fetch without a month: a refetch reads nothing', async () => {
    fetchProcurementHomeRecentDirect.mockClear()
    fetchProcurementHomeAwards.mockClear()
    for (const hook of [useProcurementHomeRecentDirect, useProcurementHomeRecentAwards]) {
      const { result, unmount } = renderHook(() => hook(null), { wrapper })
      await act(async () => {
        await result.current.refetch().catch(() => undefined)
      })
      unmount()
    }
    expect(fetchProcurementHomeRecentDirect).not.toHaveBeenCalled()
    expect(fetchProcurementHomeAwards).not.toHaveBeenCalled()
  })

  it('reads the direct purchases of the month', async () => {
    fetchProcurementHomeRecentDirect.mockClear()
    const { result } = renderHook(() => useProcurementHomeRecentDirect('2026-05'), { wrapper })
    await vi.waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(fetchProcurementHomeRecentDirect).toHaveBeenCalledWith('2026-05', 8, expect.anything())
  })

  it('reads the contract awards of the month', async () => {
    fetchProcurementHomeAwards.mockClear()
    const { result } = renderHook(() => useProcurementHomeRecentAwards('2026-10'), { wrapper })
    await vi.waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(fetchProcurementHomeAwards).toHaveBeenCalledWith({ from: '2026-10', to: '2026-10' }, 8, expect.anything())
  })
})

describe('the year’s largest contract awards', () => {
  it('reads the whole year', async () => {
    fetchProcurementHomeAwards.mockClear()
    const { result } = renderHook(() => useProcurementHomeAwards(2025), { wrapper })
    await vi.waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(fetchProcurementHomeAwards).toHaveBeenCalledWith({ from: '2025-01', to: '2025-12' }, 8, expect.anything())
  })

  it('starts from a server read without reading again', async () => {
    fetchProcurementHomeAwards.mockClear()
    const seed = { rows: [], newestFirst: false, unavailable: false }
    const { result } = renderHook(() => useProcurementHomeAwards(2025, seed), { wrapper })
    expect(result.current.data).toBe(seed)
    await act(async () => undefined)
    expect(fetchProcurementHomeAwards).not.toHaveBeenCalled()
  })
})
