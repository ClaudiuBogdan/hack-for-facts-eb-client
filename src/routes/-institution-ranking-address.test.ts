import { isRedirect } from '@tanstack/react-router'
import { describe, expect, it, vi } from 'vitest'
import { parseAppSearch } from '@/lib/router-search-codec'

/**
 * `/public-institutions` and `/entity-analytics` move once to the address without a value they cannot read, before any
 * figure is asked for: other figures under the old address would be said nowhere. The server answers the move with a 307.
 */
vi.mock('@/components/auth/use-paging-gate', () => ({ canReadLaterPagesNow: () => false }))
vi.mock('@/lib/user-preferences', () => ({ readUserCurrencyPreference: async () => 'RON', readUserInflationAdjustedPreference: async () => false }))

const { Route: Institutions } = await import('./public-institutions')
const { Route: Analytics } = await import('./entity-analytics')

type Options = {
  readonly beforeLoad?: (input: Record<string, unknown>) => unknown
  readonly loader?: (input: Record<string, unknown>) => unknown
}

/** The route's reads for an address, as the router runs them; what they threw, and what they asked for. */
async function open(route: { readonly options: unknown }, query: string, left = false) {
  const search = parseAppSearch(query) as Record<string, unknown>
  const prefetchQuery = vi.fn(async () => undefined)
  const context = { queryClient: { prefetchQuery }, publicInstitutionsPreferences: { currency: 'RON', inflationAdjusted: false } }
  const abortController = new AbortController()
  if (left) abortController.abort()
  const input = { context, search, deps: { search }, location: { search, hash: 'lista' }, abortController }
  const { beforeLoad, loader } = route.options as Options
  let thrown: unknown = null
  try {
    await beforeLoad?.(input)
    await loader?.(input)
  } catch (error) {
    thrown = error
  }
  return { thrown, asked: prefetchQuery.mock.calls.length }
}

describe.each([
  ['/public-institutions', Institutions],
  ['/entity-analytics', Analytics],
] as const)('%s', (path, route) => {
  it.each(['?view=zz', '?page=abc', '?sortOrder=x', '?filter=abc', `?filter=${encodeURIComponent('{"normalization":"zz"}')}`])('moves on from %s, and asks for nothing first', async (query) => {
    const { thrown, asked } = await open(route, `${query}&lang=en&pageSize=50`)
    expect(isRedirect(thrown)).toBe(true)
    expect((thrown as { readonly options: unknown }).options).toMatchObject({ to: path, search: { lang: 'en', pageSize: 50 }, hash: 'lista', replace: true, statusCode: 307 })
    expect((thrown as { readonly options: { readonly search: object } }).options.search).toEqual({ lang: 'en', pageSize: 50 })
    expect(asked).toBe(0)
  })

  // The page's code is still downloading when the reader opens another page: this move is over.
  it('never pulls back a reader who went elsewhere meanwhile', async () => {
    const { thrown, asked } = await open(route, '?page=abc', true)
    expect(thrown).toBeNull()
    expect(asked).toBe(0)
  })

  it('opens an address it can read where it is', async () => {
    const { thrown, asked } = await open(route, '?page=2&lang=en')
    expect(thrown).toBeNull()
    expect(asked).toBeGreaterThan(0)
  })
})
