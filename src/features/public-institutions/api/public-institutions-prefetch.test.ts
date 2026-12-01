import type { QueryClient } from '@tanstack/react-query'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const gate = vi.hoisted(() => ({ canReadLaterPagesNow: true }))

vi.mock('@/components/auth/use-paging-gate', () => ({
  canReadLaterPagesNow: () => gate.canReadLaterPagesNow,
}))

const { prefetchPublicInstitutions } = await import('./public-institutions-prefetch')

/** The ranking's page as the loader asked for it: the page is the key's fifth part (`entityAnalyticsQueryOptions`). */
async function rankingPagesRead(search: Record<string, unknown>): Promise<readonly unknown[]> {
  const prefetchQuery = vi.fn(async () => undefined)
  await prefetchPublicInstitutions({ prefetchQuery } as unknown as QueryClient, search, { currency: 'RON', inflationAdjusted: false })
  const calls = prefetchQuery.mock.calls as unknown as readonly (readonly [{ readonly queryKey: readonly unknown[] }])[]
  return calls
    .map(([options]) => options.queryKey)
    .filter((key) => key[0] === 'native-entity-analytics')
    .map((key) => key[4])
}

beforeEach(() => {
  gate.canReadLaterPagesNow = true
})

describe('prefetchPublicInstitutions and the paging rule (owner, 1 December 2026)', () => {
  it('reads the first page on the server, and wherever the visitor is not known signed in, whatever page the address asks', async () => {
    gate.canReadLaterPagesNow = false
    expect(await rankingPagesRead({ page: 3 })).toEqual([1])
  })

  it('reads the page the address asks for a visitor known signed in', async () => {
    expect(await rankingPagesRead({ page: 3 })).toEqual([3])
  })

  it('reads the first page as it always did', async () => {
    gate.canReadLaterPagesNow = false
    expect(await rankingPagesRead({})).toEqual([1])
  })
})
