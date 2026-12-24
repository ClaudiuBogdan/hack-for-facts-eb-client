import { renderHook } from '@testing-library/react'
import { StrictMode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { RecordUnread } from './page-response'
import { useReadUnreadRecord } from './use-unread-record'

const invalidate = vi.hoisted(() => vi.fn())
vi.mock('@tanstack/react-router', () => ({ useRouter: () => ({ invalidate }) }))

describe('useReadUnreadRecord', () => {
  beforeEach(() => invalidate.mockReset())

  it('runs the loader again, once, for a render the server could not name', () => {
    const { rerender } = renderHook(({ data }: { readonly data: RecordUnread }) => useReadUnreadRecord(data), {
      initialProps: { data: { recordUnread: true } },
      wrapper: StrictMode,
    })
    expect(invalidate).toHaveBeenCalledExactlyOnceWith({ sync: true })
    // The loader's answer: nothing more to read.
    rerender({ data: {} })
    expect(invalidate).toHaveBeenCalledOnce()
  })

  it('reads nothing again for a record the server read, or before any loader data', () => {
    renderHook(() => useReadUnreadRecord({}))
    renderHook(() => useReadUnreadRecord(undefined))
    expect(invalidate).not.toHaveBeenCalled()
  })
})
