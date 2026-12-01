import { beforeEach, describe, expect, it, vi } from 'vitest'

const routeStub = vi.fn((options: Record<string, unknown>) => options)
const gate = vi.hoisted(() => ({ canReadLaterPagesNow: true }))

vi.mock('@tanstack/react-router', () => ({
  createFileRoute: () => routeStub,
}))

vi.mock('@/components/auth/use-paging-gate', () => ({
  canReadLaterPagesNow: () => gate.canReadLaterPagesNow,
}))

vi.mock('@/lib/user-preferences', () => ({
  readUserCurrencyPreference: async () => 'RON',
  readUserInflationAdjustedPreference: async () => false,
}))

const { Route } = await import('./entity-analytics')

const route = Route as unknown as {
  readonly beforeLoad: (input: { readonly context: { readonly queryClient: unknown }; readonly search: Record<string, unknown> }) => Promise<unknown>
}

/** The table's page as the loader asked for it: the page is the key's fifth part (`entityAnalyticsQueryOptions`). */
async function pagesRead(search: Record<string, unknown>): Promise<readonly unknown[]> {
  const prefetchQuery = vi.fn(async () => undefined)
  await route.beforeLoad({ context: { queryClient: { prefetchQuery } }, search })
  const calls = prefetchQuery.mock.calls as unknown as readonly (readonly [{ readonly queryKey: readonly unknown[] }])[]
  return calls.map(([options]) => options.queryKey[4])
}

beforeEach(() => {
  gate.canReadLaterPagesNow = true
})

describe('/entity-analytics loader and the paging rule (owner, 1 December 2026)', () => {
  it('reads the first page on the server, and wherever the visitor is not known signed in, whatever page the address asks', async () => {
    gate.canReadLaterPagesNow = false
    expect(await pagesRead({ page: 4 })).toEqual([1])
  })

  it('reads the page the address asks for a visitor known signed in', async () => {
    expect(await pagesRead({ page: 4 })).toEqual([4])
  })
})
