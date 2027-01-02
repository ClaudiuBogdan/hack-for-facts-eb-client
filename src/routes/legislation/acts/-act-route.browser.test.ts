import { QueryClient } from '@tanstack/react-query'
import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * The act loader in the browser (a client navigation, a hover's preload, the re-run after a late server render) reads
 * the act as it did before the SSR deadline existed: it never loads the deadline modules, so a chunk that fails to load
 * cannot fail it. Its own file: a module's mock factory runs once per file, on its first import, so here a call proves
 * an import (review of 3e8eeb866).
 */

const NOT_FOUND = { notFound: true }
vi.mock('@tanstack/react-router', () => ({
  createFileRoute: () => (options: Record<string, unknown>) => options,
  notFound: () => NOT_FOUND,
  redirect: (options: Record<string, unknown>) => ({ redirect: options }),
}))
const { fetchLegalActDetail, fetchLegalActAccess } = vi.hoisted(() => ({ fetchLegalActDetail: vi.fn(), fetchLegalActAccess: vi.fn() }))
vi.mock('@/features/legal/api/legal-act-api', () => ({ fetchLegalActDetail }))
vi.mock('@/features/legal/api/legal-act-access-api', () => ({ fetchLegalActAccess }))
vi.mock('@/lib/ssr/loader-blocking', () => ({ shouldBlockLoaderForSsr: () => false }))
// The deadline modules, as a chunk that fails to load: recorded, then refused.
const loaded = vi.hoisted(() => [] as string[])
vi.mock('@/features/entities/page-core/bootstrap/entity-page-ssr-deadline', () => {
  loaded.push('entity-page-ssr-deadline')
  throw new Error('Failed to fetch dynamically imported module')
})
vi.mock('@/features/legal/lib/legal-act-ssr-deadline', () => {
  loaded.push('legal-act-ssr-deadline')
  throw new Error('Failed to fetch dynamically imported module')
})

import { legalActDetailFixture } from '@/features/legal/mocks/fixtures/legal-act-detail'
import { buildLegalActSeoSnapshot } from '@/features/legal/seo/legal-act-seo-snapshot'
import { Route } from './$actId'

const route = Route as unknown as {
  readonly loader: (input: { readonly params: { readonly actId: string }; readonly abortController: AbortController; readonly context: { readonly queryClient: QueryClient } }) => Promise<unknown>
}
const load = (actId: string) => route.loader({ params: { actId }, abortController: new AbortController(), context: { queryClient: new QueryClient() } })

beforeEach(() => {
  fetchLegalActDetail.mockReset()
  fetchLegalActAccess.mockReset()
  fetchLegalActAccess.mockResolvedValue(null)
})

describe('the act loader in the browser', () => {
  it('reads the act as before, without loading the deadline modules', async () => {
    fetchLegalActDetail.mockResolvedValueOnce(legalActDetailFixture)
    fetchLegalActAccess.mockResolvedValueOnce({ indexing: 'OPEN', indexingReason: 'OPEN', subject: 'privind Codul penal' })
    await expect(load('103524')).resolves.toEqual({
      act: legalActDetailFixture,
      seo: buildLegalActSeoSnapshot(legalActDetailFixture, { indexable: true, open: true, subject: 'privind Codul penal' }),
      quotable: true,
      today: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) as unknown,
    })
    expect(loaded).toEqual([])
  })

  it('closes the act to indexing when the access signal answers at 3 s: the browser keeps its 2 s cutoff', async () => {
    fetchLegalActDetail.mockResolvedValueOnce(legalActDetailFixture)
    fetchLegalActAccess.mockReturnValueOnce(new Promise((resolve) => setTimeout(() => resolve({ indexing: 'OPEN', indexingReason: 'OPEN', subject: 'privind Codul penal' }), 3000)))
    const started = Date.now()
    const data = (await load('103524')) as { readonly act: unknown; readonly seo: { readonly indexable: boolean; readonly subject: string | null } }
    expect(Date.now() - started).toBeLessThan(2900)
    expect(data.act).toBe(legalActDetailFixture)
    expect(data.seo).toMatchObject({ indexable: false, subject: null })
    expect(loaded).toEqual([])
  }, 10_000)

  it('answers 404 and keeps a failed read an error, as before, without loading them', async () => {
    fetchLegalActDetail.mockResolvedValueOnce(null)
    await expect(load('999999999')).rejects.toBe(NOT_FOUND)
    const failure = new Error('API down')
    fetchLegalActDetail.mockRejectedValueOnce(failure)
    await expect(load('6753')).rejects.toBe(failure)
    expect(loaded).toEqual([])
  })
})
