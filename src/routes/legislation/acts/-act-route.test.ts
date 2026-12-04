import { describe, expect, it, vi } from 'vitest'

const NOT_FOUND = { notFound: true }
vi.mock('@tanstack/react-router', () => ({
  createFileRoute: () => (options: Record<string, unknown>) => options,
  notFound: () => NOT_FOUND,
}))
const { fetchLegalActDetail } = vi.hoisted(() => ({ fetchLegalActDetail: vi.fn() }))
vi.mock('@/features/legal/api/legal-act-api', () => ({ fetchLegalActDetail }))
vi.mock('@/lib/ssr/page-response', () => ({ readRequestOrigin: () => 'https://transparenta.eu' }))

import { legalActDetailFixture } from '@/features/legal/mocks/fixtures/legal-act-detail'
import { buildLegalActSeoSnapshot } from '@/features/legal/seo/legal-act-seo-snapshot'
import { Route } from './$actId'

type Options = {
  readonly beforeLoad: (input: { readonly params: { readonly actId: string } }) => void
  readonly loader: (input: { readonly params: { readonly actId: string }; readonly abortController: AbortController }) => Promise<unknown>
  readonly head: (input: { readonly loaderData?: unknown; readonly match: { readonly context: { readonly locale: 'ro' | 'en' }; readonly search: object } }) => { readonly meta?: unknown[] }
}
const route = Route as unknown as Options
const load = (actId: string) => route.loader({ params: { actId }, abortController: new AbortController() })

/** Contract C1 on the act page (legislation-plan.md §4.1): 404 only on a definite miss, never on a failed read. */
describe('the act route status', () => {
  it('answers 404 before any read for an id that is no act id', () => {
    for (const actId of ['abc', '0', '007', '12345678901234567890']) {
      expect(() => route.beforeLoad({ params: { actId } })).toThrow()
      try {
        route.beforeLoad({ params: { actId } })
      } catch (error) {
        expect(error).toBe(NOT_FOUND)
      }
    }
    expect(() => route.beforeLoad({ params: { actId: '6753' } })).not.toThrow()
  })

  it('answers 404 when the API says the act does not exist', async () => {
    fetchLegalActDetail.mockResolvedValueOnce(null)
    await expect(load('999999999')).rejects.toBe(NOT_FOUND)
  })

  it('keeps a failed read an error, never a 404', async () => {
    const failure = new Error('API down')
    fetchLegalActDetail.mockRejectedValueOnce(failure)
    await expect(load('6753')).rejects.toBe(failure)
  })

  it('carries the act and the request origin for the head', async () => {
    fetchLegalActDetail.mockResolvedValueOnce(legalActDetailFixture)
    await expect(load('103524')).resolves.toEqual({ act: legalActDetailFixture, seo: buildLegalActSeoSnapshot(legalActDetailFixture), siteUrl: 'https://transparenta.eu' })
  })

  it('writes no head of its own without an act', () => {
    expect(route.head({ match: { context: { locale: 'ro' }, search: {} } })).toEqual({})
  })
})
