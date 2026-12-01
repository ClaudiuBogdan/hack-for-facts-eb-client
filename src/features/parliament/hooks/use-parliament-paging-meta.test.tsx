/**
 * The answers only a signed-in visitor may read (owner, 1 December 2026: an
 * anonymous visitor reads a list's first page only) carry `AUTH_SCOPED_META`,
 * so the cache drops them when the identity changes: every page of the
 * "load more" lists, and a pager's pages past the first. A first page, which
 * the hub's server read shares, carries none.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook } from '@testing-library/react'
import type { PropsWithChildren } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { AUTH_SCOPED_META } from '@/lib/auth/auth-scope'

vi.mock('../api/parliament-api', () => {
  const page = () => Promise.resolve({ hasNextPage: false, endCursor: null })
  return {
    fetchParliamentMembers: page,
    fetchParliamentBills: page,
    fetchParliamentAgendas: page,
    fetchParliamentMemberInitiatives: page,
    fetchParliamentVotes: page,
    fetchParliamentMemberVotingHistory: page,
    fetchParliamentMemberSpeeches: page,
    fetchParliamentSpeeches: page,
    fetchParliamentStenogramSessions: page,
  }
})

const hooks = await import('./use-parliament-data')

function metaOf(useRead: () => unknown) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const wrapper = ({ children }: PropsWithChildren) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  renderHook(useRead, { wrapper })
  return queryClient.getQueryCache().getAll()[0]?.meta
}

describe('the parliament lists’ paged reads', () => {
  it('mark a pager’s later pages, never its first', () => {
    expect(metaOf(() => hooks.useParliamentMembers({ page: 2 }))).toEqual(AUTH_SCOPED_META)
    expect(metaOf(() => hooks.useParliamentMembers({}))).toBeUndefined()
    expect(metaOf(() => hooks.useParliamentBills({ page: 3 }))).toEqual(AUTH_SCOPED_META)
    expect(metaOf(() => hooks.useParliamentBills({ page: 1 }))).toBeUndefined()
    expect(metaOf(() => hooks.useParliamentAgendas(4))).toEqual(AUTH_SCOPED_META)
    expect(metaOf(() => hooks.useParliamentAgendas(1))).toBeUndefined()
    expect(metaOf(() => hooks.useParliamentMemberInitiatives('m-1', 2, 10))).toEqual(AUTH_SCOPED_META)
    expect(metaOf(() => hooks.useParliamentMemberInitiatives('m-1', 1, 10))).toBeUndefined()
  })

  it('mark every "load more" list', () => {
    for (const read of [
      () => hooks.useParliamentVotesBrowse({}),
      () => hooks.useParliamentMemberVotingHistory('m-1'),
      () => hooks.useParliamentMemberSpeeches('m-1'),
      () => hooks.useParliamentSpeeches(),
      () => hooks.useParliamentStenogramSessions(),
    ]) {
      expect(metaOf(read)).toEqual(AUTH_SCOPED_META)
    }
  })
})
