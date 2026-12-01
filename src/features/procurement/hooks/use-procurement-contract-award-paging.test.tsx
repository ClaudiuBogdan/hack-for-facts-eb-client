import type { ReactNode } from 'react'
import { QueryClientProvider } from '@tanstack/react-query'
import { renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { createTestQueryClient } from '@/test/test-utils'
import { DA_NAMES_META } from '../lib/disclosure-cache'

vi.mock('../api/procurement-contract-award-api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../api/procurement-contract-award-api')>()),
  fetchBuyerContractAwards: () => new Promise(() => undefined),
  fetchWinnerContractAwards: () => new Promise(() => undefined),
}))

const { useBuyerContractAwards, useWinnerContractAwards } = await import('./use-procurement-contract-award')

/**
 * A later page of a contract-award list is a signed-in reader's (owner, 1 December 2026): its answer is dropped when the
 * reader changes (`authScoped`), and it stays a D6 read, removed once no page shows it. The first page is everyone's.
 */
describe('contract-award pages past the first', () => {
  const metaOf = (hook: () => unknown) => {
    const client = createTestQueryClient()
    const wrapper = ({ children }: { readonly children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
    renderHook(hook, { wrapper })
    return client.getQueryCache().getAll()[0]?.meta
  }

  it('marks a buyer’s later page as the reader’s, and keeps it a D6 read', () => {
    const request = { cui: '4364446', from: '2025-01-01', to: '2025-12-31', sort: 'awardDayDesc', page: 2 } as const
    expect(metaOf(() => useBuyerContractAwards(request))).toEqual({ [DA_NAMES_META]: true, authScoped: true })
    expect(metaOf(() => useBuyerContractAwards({ ...request, page: 1 }))).toEqual({ [DA_NAMES_META]: true })
  })

  it('marks a winner’s later page as the reader’s, and keeps it a D6 read', () => {
    const request = { code: '14837428', year: null, sort: 'awardDayDesc', page: 3 } as const
    expect(metaOf(() => useWinnerContractAwards(request))).toEqual({ [DA_NAMES_META]: true, authScoped: true })
    expect(metaOf(() => useWinnerContractAwards({ ...request, page: 1 }))).toEqual({ [DA_NAMES_META]: true })
  })
})
