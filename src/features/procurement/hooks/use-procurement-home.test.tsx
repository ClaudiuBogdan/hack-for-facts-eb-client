import type { ReactNode } from 'react'
import { QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { createTestQueryClient } from '@/test/test-utils'

const fetchProcurementHomeMarks = vi.fn(async () => ({ total: 0, rows: [] }))
const fetchProcurementHomeAwards = vi.fn(async () => ({ rows: [], newestFirst: false, unavailable: false }))
vi.mock('../api/procurement-home-api', () => ({
  fetchProcurementHomeNational: vi.fn(),
  fetchProcurementHomeCategories: vi.fn(),
  fetchProcurementHomeMarks: (...args: unknown[]) => fetchProcurementHomeMarks(...(args as [])),
  fetchProcurementHomeAwards: (...args: unknown[]) => fetchProcurementHomeAwards(...(args as [])),
}))

const { useProcurementHomeAwards, useProcurementHomeMarks, useProcurementHomeMonthAwards } = await import('./use-procurement-home')

const wrapper = ({ children }: { readonly children: ReactNode }) => <QueryClientProvider client={createTestQueryClient()}>{children}</QueryClientProvider>

describe('a month’s largest contract awards', () => {
  it('has no fetch without a month: a refetch reads nothing', async () => {
    fetchProcurementHomeAwards.mockClear()
    const { result } = renderHook(() => useProcurementHomeMonthAwards(null), { wrapper })
    await act(async () => {
      await result.current.refetch().catch(() => undefined)
    })
    expect(fetchProcurementHomeAwards).not.toHaveBeenCalled()
  })

  it('reads the month', async () => {
    fetchProcurementHomeAwards.mockClear()
    const { result } = renderHook(() => useProcurementHomeMonthAwards('2026-10'), { wrapper })
    await vi.waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(fetchProcurementHomeAwards).toHaveBeenCalledWith({ from: '2026-10', to: '2026-10' }, 6, expect.anything())
  })
})

describe('the year’s drawing', () => {
  it('is read only while the page shows it', async () => {
    fetchProcurementHomeMarks.mockClear()
    const hidden = renderHook(() => useProcurementHomeMarks(2025, false), { wrapper })
    await act(async () => undefined)
    expect(fetchProcurementHomeMarks).not.toHaveBeenCalled()
    hidden.unmount()
    const { result } = renderHook(() => useProcurementHomeMarks(2025, true), { wrapper })
    await vi.waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(fetchProcurementHomeMarks).toHaveBeenCalledWith(2025, expect.anything())
  })
})

describe('the year’s largest contract awards', () => {
  it('reads the whole year', async () => {
    fetchProcurementHomeAwards.mockClear()
    const { result } = renderHook(() => useProcurementHomeAwards(2025), { wrapper })
    await vi.waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(fetchProcurementHomeAwards).toHaveBeenCalledWith({ from: '2025-01', to: '2025-12' }, 6, expect.anything())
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
