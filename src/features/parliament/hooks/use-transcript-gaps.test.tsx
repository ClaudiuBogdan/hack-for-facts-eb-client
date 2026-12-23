import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const fetchTranscriptReach = vi.fn()
vi.mock('../api/transcript-reach-api', () => ({ fetchTranscriptReach: (...args: unknown[]) => fetchTranscriptReach(...args) as unknown }))

const { useTranscriptGaps } = await import('./use-transcript-gaps')

const REACH = {
  camera: { lastSitting: '2026-12-16', lastVote: '2026-12-22', lastDueVote: '2026-11-25' },
  senat: { lastSitting: '2026-11-16', lastVote: '2026-12-21', lastDueVote: '2026-11-25' },
}
const SENATE = { chamber: 'senat', lastSitting: '2026-11-16', lastVote: '2026-12-21' }

function page() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return ({ children }: { readonly children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
}

describe('the chambers whose transcripts have stopped', () => {
  beforeEach(() => fetchTranscriptReach.mockReset().mockResolvedValue(REACH))

  it('names only the chamber that is late', async () => {
    const { result } = renderHook(() => useTranscriptGaps(), { wrapper: page() })
    expect(result.current).toEqual([])
    await waitFor(() => expect(result.current).toEqual([SENATE]))
  })

  it('answers nothing where it is off, even after another page has read it', async () => {
    const wrapper = page()
    const list = renderHook(() => useTranscriptGaps(), { wrapper })
    await waitFor(() => expect(list.result.current).toEqual([SENATE]))
    expect(renderHook(() => useTranscriptGaps(false), { wrapper }).result.current).toEqual([])
  })

  it('answers nothing when the read fails or has nothing', async () => {
    fetchTranscriptReach.mockRejectedValue(new Error('down'))
    const failed = renderHook(() => useTranscriptGaps(), { wrapper: page() })
    await waitFor(() => expect(fetchTranscriptReach).toHaveBeenCalled())
    expect(failed.result.current).toEqual([])
    fetchTranscriptReach.mockResolvedValue(null)
    expect(renderHook(() => useTranscriptGaps(), { wrapper: page() }).result.current).toEqual([])
  })
})
