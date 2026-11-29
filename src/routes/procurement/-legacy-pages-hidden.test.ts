import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * PROC-001 (owner, 29 November 2026, via root: "Hide pages"): the contract and procedure pages read legacy procurement
 * only, which the API retired. With the real switch (`legacy-pages.ts`), both answer 404 without reading anything, on the
 * server and in the browser, their 404 names no record, and nothing links to them.
 */

const routeStub = vi.fn((options: Record<string, unknown>) => options)
const notFoundError = new Error('not-found')
vi.mock('@tanstack/react-router', () => ({
  createFileRoute: () => routeStub,
  notFound: () => notFoundError,
}))

const readContract = vi.fn()
const readProcedure = vi.fn()
vi.mock('@/features/procurement/api/procurement-contract-ssr', () => ({ readProcurementContractForSsr: (...args: unknown[]) => readContract(...args) }))
vi.mock('@/features/procurement/api/procurement-procedure-ssr', () => ({ readProcurementProcedureForSsr: (...args: unknown[]) => readProcedure(...args) }))
vi.mock('@/lib/i18n', () => ({ translatorFor: () => ({ _: () => 'descriere' }) }))

const { LEGACY_RECORD_PAGES_HIDDEN } = await import('@/features/procurement/lib/legacy-pages')
const contracts = (await import('./contracts/$id')).Route as unknown as HiddenRoute
const procedures = (await import('./procedures/$id')).Route as unknown as HiddenRoute
const { recordDetailLink } = await import('@/features/procurement/lib/record-accessors')
const { mapSearchResult } = await import('@/features/entity-search/api/graphql/entity-search-mappers')

interface HiddenRoute {
  readonly loader: (input: { readonly context: { readonly queryClient: unknown }; readonly params: { readonly id: string } }) => Promise<unknown>
  readonly head: (input: { readonly params: { readonly id: string }; readonly loaderData?: unknown; readonly match: { readonly context: { readonly locale: string; readonly queryClient: unknown } } }) => unknown
}

const queryClient = { prefetchQuery: vi.fn(() => new Promise(() => undefined)), getQueryData: vi.fn(() => undefined) }

/** Runs `body` with `globalThis.window` removed: the real loader-blocking sniff then says „server". */
async function asServerRender<T>(body: () => Promise<T>): Promise<T> {
  const realWindow = globalThis.window
  Reflect.deleteProperty(globalThis, 'window')
  try {
    return await body()
  } finally {
    Object.defineProperty(globalThis, 'window', { value: realWindow, configurable: true, writable: true })
  }
}

beforeEach(() => {
  readContract.mockReset()
  readProcedure.mockReset()
  queryClient.prefetchQuery.mockClear()
})

describe('the contract and procedure pages, hidden (PROC-001)', () => {
  it('are hidden', () => {
    expect(LEGACY_RECORD_PAGES_HIDDEN).toBe(true)
  })

  it.each([
    ['contract', () => contracts, '1234'],
    ['procedure', () => procedures, '100013213'],
  ] as const)('a %s page answers 404, reading nothing, on the server and in the browser', async (_kind, route, id) => {
    await expect(asServerRender(() => route().loader({ context: { queryClient }, params: { id } }))).rejects.toBe(notFoundError)
    await expect(route().loader({ context: { queryClient }, params: { id } })).rejects.toBe(notFoundError)
    expect(readContract).not.toHaveBeenCalled()
    expect(readProcedure).not.toHaveBeenCalled()
    expect(queryClient.prefetchQuery).not.toHaveBeenCalled()
  })

  it.each([
    ['contract', () => contracts],
    ['procedure', () => procedures],
  ] as const)('a %s page’s 404 names no record and claims no canonical address', (_kind, route) => {
    expect(route().head({ params: { id: '1234' }, match: { context: { locale: 'ro', queryClient } } })).toEqual({})
  })

  it('links no record card to a procedure, a contract or a contract’s modification; a direct purchase keeps its page', () => {
    const base = { id: '7', title: null, authority: null, supplier: null } as const
    expect(recordDetailLink({ ...base, grain: 'procedure' } as never)).toBeNull()
    expect(recordDetailLink({ ...base, grain: 'contract' } as never)).toBeNull()
    expect(recordDetailLink({ ...base, grain: 'modification', contractId: '9' } as never)).toBeNull()
    expect(recordDetailLink({ ...base, grain: 'direct_acquisition' } as never)).toEqual({ to: '/procurement/direct-acquisitions/$id', params: { id: '7' } })
  })

  it('leaves contracts and procedures out of search: their hits and their kind’s facet', () => {
    const hit = (docType: string, docId: string) => ({
      id: `${docType}:${docId}`, docType, title: docType, subtitle: null, snippet: null, countyName: null, roles: [], isActive: null,
      company: null, isUat: null, entityTags: [], ngoRegistryNumber: null, ngoRegistryStatus: null, identifiers: [], cuis: [],
      docId, docKey: docId, url: null, score: '1',
    })
    const result = mapSearchResult({
      query: 'drum',
      engine: 'meilisearch',
      degraded: false,
      estimatedTotalHits: 3,
      facets: [
        { field: 'doc_type', value: 'procurement_contract', count: 1 },
        { field: 'doc_type', value: 'procurement_procedure', count: 1 },
        { field: 'doc_type', value: 'legal_act', count: 1 },
      ],
      hits: [hit('procurement_contract', '1'), hit('procurement_procedure', '2'), hit('legal_act', '3')],
      generation: null,
      companyScope: null,
      companyContribution: null,
      companyContributionReason: null,
      continuation: { candidatesReturned: 3, nextOffset: null },
    } as never)
    expect(result.hits.map((entry) => entry.docType)).toEqual(['legal_act'])
    expect(result.facets.map((facet) => facet.value)).toEqual(['legal_act'])
    // The server's paging stands: the page simply shows fewer rows.
    expect(result.continuation).toEqual({ candidatesReturned: 3, nextOffset: null })
  })
})
