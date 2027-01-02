import type { ReactNode } from 'react'
import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { LegalRenderData } from '../lib/tldf/schemas'

vi.mock('../api/legal-render-api', () => ({
  fetchLegalRender: vi.fn(async (documentId: string) => ({ documentId }) as unknown as LegalRenderData),
}))

import { fetchLegalRender } from '../api/legal-render-api'
import { isLegalV2DocumentId, useLegalRender } from './use-legal-render'

/**
 * Reopening a text must not reuse a legal_v2 render the server may have
 * withdrawn since (server confirm review #5): a v2 read revalidates on every
 * mount; a legacy generation, immutable, stays fresh for 30 minutes.
 */
describe('useLegalRender freshness per source', () => {
  // One client across mounts: the cache survives a close and a reopen.
  let client: QueryClient
  const wrapper = ({ children }: { readonly children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  )

  beforeEach(() => {
    client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } })
    vi.mocked(fetchLegalRender).mockClear()
  })

  const openAndClose = async (documentId: string, options?: { legalV2?: boolean }) => {
    const { result, unmount } = renderHook(() => useLegalRender(documentId, options), { wrapper })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    unmount()
  }

  it('refetches a legal_v2 form on reopen', async () => {
    await openAndClose('f900012')
    await openAndClose('f900012')
    expect(vi.mocked(fetchLegalRender)).toHaveBeenCalledTimes(2)
  })

  it("refetches on reopen whenever the act's source is legal_v2, whatever the id", async () => {
    await openAndClose('900012', { legalV2: true })
    await openAndClose('900012', { legalV2: true })
    expect(vi.mocked(fetchLegalRender)).toHaveBeenCalledTimes(2)
  })

  it('gives a legal_v2 text only once this opening has its own answer', async () => {
    await openAndClose('f900012')
    let answer: (data: LegalRenderData) => void = () => undefined
    vi.mocked(fetchLegalRender).mockReturnValueOnce(new Promise((resolve) => (answer = resolve)))
    const { result } = renderHook(() => useLegalRender('f900012'), { wrapper })
    expect(result.current).toMatchObject({ isSuccess: false, isError: false, isLoading: true, data: undefined })
    answer({ documentId: 'f900012' } as unknown as LegalRenderData)
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data).toEqual({ documentId: 'f900012' })
  })

  it.each([
    ['on a reopen', false],
    ['asked again within one opening', true],
  ])('gives no text after a failed answer, %s', async (_when, sameOpening) => {
    const first = renderHook(() => useLegalRender('f900012'), { wrapper })
    await waitFor(() => expect(first.result.current.isSuccess).toBe(true))
    if (!sameOpening) first.unmount()
    vi.mocked(fetchLegalRender).mockRejectedValueOnce(new Error('refused'))
    const { result } = sameOpening ? first : renderHook(() => useLegalRender('f900012'), { wrapper })
    if (sameOpening) void result.current.refetch()
    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(result.current).toMatchObject({ isSuccess: false, isLoading: false, data: undefined })
  })

  it('waits for the connection when a failed text is asked again offline', async () => {
    const { result } = renderHook(() => useLegalRender('f900012'), { wrapper })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    vi.mocked(fetchLegalRender).mockRejectedValueOnce(new Error('refused'))
    void result.current.refetch()
    await waitFor(() => expect(result.current.isError).toBe(true))
    try {
      act(() => onlineManager.setOnline(false))
      act(() => void result.current.refetch())
      await waitFor(() => expect(result.current).toMatchObject({ isSuccess: false, isError: false, isLoading: true, data: undefined }))
    } finally {
      act(() => onlineManager.setOnline(true))
    }
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
  })

  it.each([
    ['and read well', false],
    ['and refused at last', true],
  ])('asks again when the read of a text opened before, %s, is given up, as on a sign-in', async (_before, refused) => {
    await openAndClose('f900012')
    if (refused) {
      vi.mocked(fetchLegalRender).mockRejectedValueOnce(new Error('refused'))
      const earlier = renderHook(() => useLegalRender('f900012'), { wrapper })
      await waitFor(() => expect(earlier.result.current.isError).toBe(true))
      earlier.unmount()
    }
    vi.mocked(fetchLegalRender).mockClear()
    vi.mocked(fetchLegalRender).mockReturnValueOnce(new Promise(() => undefined))
    const seen: boolean[] = []
    const { result } = renderHook(() => {
      const read = useLegalRender('f900012')
      seen.push(read.isError)
      return read
    }, { wrapper })
    expect(result.current.isLoading).toBe(true)
    await act(() => client.cancelQueries())
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(vi.mocked(fetchLegalRender)).toHaveBeenCalledTimes(2)
    // The earlier opening's failure is not shown as this one's meanwhile.
    expect(seen).not.toContain(true)
  })

  it('waits anew on the next opening after a failed answer', async () => {
    await openAndClose('f900012')
    vi.mocked(fetchLegalRender).mockRejectedValueOnce(new Error('refused'))
    const failed = renderHook(() => useLegalRender('f900012'), { wrapper })
    await waitFor(() => expect(failed.result.current.isError).toBe(true))
    failed.unmount()
    vi.mocked(fetchLegalRender).mockReturnValueOnce(new Promise(() => undefined))
    const { result } = renderHook(() => useLegalRender('f900012'), { wrapper })
    expect(result.current).toMatchObject({ isSuccess: false, isError: false, isLoading: true, data: undefined, error: null })
  })

  it('serves a legacy generation from the cache on reopen', async () => {
    await openAndClose('171282')
    await openAndClose('171282')
    expect(vi.mocked(fetchLegalRender)).toHaveBeenCalledTimes(1)
  })

  it('tells a legal_v2 form id from a legacy page id', () => {
    expect(isLegalV2DocumentId('f900012')).toBe(true)
    expect(isLegalV2DocumentId('171282')).toBe(false)
    expect(isLegalV2DocumentId('f')).toBe(false)
  })
})
