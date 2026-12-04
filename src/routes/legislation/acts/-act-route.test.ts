import { describe, expect, it, vi } from 'vitest'

const NOT_FOUND = { notFound: true }
vi.mock('@tanstack/react-router', () => ({
  createFileRoute: () => (options: Record<string, unknown>) => options,
  notFound: () => NOT_FOUND,
  redirect: (options: Record<string, unknown>) => ({ redirect: options }),
}))
const { fetchLegalActDetail, fetchLegalActAccess } = vi.hoisted(() => ({ fetchLegalActDetail: vi.fn(), fetchLegalActAccess: vi.fn() }))
vi.mock('@/features/legal/api/legal-act-api', () => ({ fetchLegalActDetail }))
vi.mock('@/features/legal/api/legal-act-access-api', () => ({ fetchLegalActAccess }))
vi.mock('@/lib/ssr/page-response', () => ({ readRequestOrigin: () => 'https://transparenta.eu' }))

import { legalActDetailFixture } from '@/features/legal/mocks/fixtures/legal-act-detail'
import { buildLegalActSeoSnapshot } from '@/features/legal/seo/legal-act-seo-snapshot'
import { Route } from './$actId'

type Options = {
  readonly beforeLoad: (input: { readonly params: { readonly actId: string }; readonly location?: { readonly search: object; readonly hash: string } }) => void
  readonly loader: (input: { readonly params: { readonly actId: string }; readonly abortController: AbortController }) => Promise<unknown>
  readonly head: (input: { readonly loaderData?: unknown; readonly match: { readonly context: { readonly locale: 'ro' | 'en' }; readonly search: object } }) => { readonly meta?: unknown[] }
}
const route = Route as unknown as Options
const load = (actId: string) => route.loader({ params: { actId }, abortController: new AbortController() })

/** Contract C1 on the act page (legislation-plan.md §4.1): 404 only on a definite miss, never on a failed read. */
describe('the act route status', () => {
  it('answers 404 before any read for an id that is no act id', () => {
    for (const actId of ['abc', '0', '10000000001', '9'.repeat(20)]) {
      expect(() => route.beforeLoad({ params: { actId }, location: { search: {}, hash: '' } })).toThrow()
      try {
        route.beforeLoad({ params: { actId }, location: { search: {}, hash: '' } })
      } catch (error) {
        expect(error).toBe(NOT_FOUND)
      }
    }
    expect(() => route.beforeLoad({ params: { actId: '6753' }, location: { search: {}, hash: '' } })).not.toThrow()
  })

  it('moves a zero-padded id to its spelling, 301, keeping the search', () => {
    let thrown: unknown
    try {
      route.beforeLoad({ params: { actId: '0103524' }, location: { search: { doc: 'x' }, hash: '' } })
    } catch (error) {
      thrown = error
    }
    expect(thrown).toMatchObject({ redirect: { to: '/legislation/acts/$actId', params: { actId: '103524' }, search: { doc: 'x' }, statusCode: 301 } })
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

  it('carries the act, its access signal and the request origin for the head', async () => {
    fetchLegalActDetail.mockResolvedValueOnce(legalActDetailFixture)
    fetchLegalActAccess.mockResolvedValueOnce({ indexing: 'OPEN', indexingReason: 'OPEN', subject: 'privind Codul penal' })
    await expect(load('103524')).resolves.toEqual({
      act: legalActDetailFixture,
      seo: buildLegalActSeoSnapshot(legalActDetailFixture, { indexable: true, open: true, subject: 'privind Codul penal' }),
      siteUrl: 'https://transparenta.eu',
    })
  })

  it('closes the act to indexing, and still renders it, when its signal cannot be read', async () => {
    fetchLegalActDetail.mockResolvedValueOnce(legalActDetailFixture)
    fetchLegalActAccess.mockResolvedValueOnce(null)
    const data = (await load('103524')) as { readonly seo: { readonly indexable: boolean; readonly subject: string | null } }
    expect(data.seo).toMatchObject({ indexable: false, subject: null })
  })

  it('writes no head of its own without an act', () => {
    expect(route.head({ match: { context: { locale: 'ro' }, search: {} } })).toEqual({})
  })

  it('answers 404 without waiting for the access read (review round 1)', async () => {
    fetchLegalActDetail.mockResolvedValueOnce(null)
    fetchLegalActAccess.mockReturnValueOnce(new Promise(() => undefined))
    const outcome = await Promise.race([load('999999999').catch((error: unknown) => error), new Promise((resolve) => setTimeout(() => resolve('waited'), 500))])
    expect(outcome).toBe(NOT_FOUND)
  })

  it('renders the act with a closed head when the access read stalls past its deadline (review round 1)', async () => {
    fetchLegalActDetail.mockResolvedValueOnce(legalActDetailFixture)
    fetchLegalActAccess.mockReturnValueOnce(new Promise(() => undefined))
    const data = (await load('103524')) as { readonly act: unknown; readonly seo: { readonly indexable: boolean } }
    expect(data.act).toBe(legalActDetailFixture)
    expect(data.seo.indexable).toBe(false)
  }, 8000)
})
