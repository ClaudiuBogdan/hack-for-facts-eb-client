import type { ReactNode } from 'react'
import { QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createTestQueryClient } from '@/test/test-utils'
import { GraphQLRequestError } from '@/lib/graphql/graphql-client'
import { render } from '@testing-library/react'
import vocabulary from '@/assets/entity-tags.json'
import { getSearchFilter, tagSearchFilters } from '@/features/landing/lib/search-filters'
import type { EntitySearchHit, EntitySearchResult } from '@/schemas/entity-search'
import { LANDING_SEARCH_TYPES, resultLink, useEntitySelection, useSearchResults } from '@/features/landing/hooks/use-landing-search'
import { indexUatSearchDirectory } from '@/features/landing/lib/uat-search-ranking'
import { announcement, ResultRowContent } from '@/features/landing/components/search/search-parts'

const navigate = vi.fn()
const searchEntities = vi.fn()
const loadDirectory = vi.fn()
const searchLaws = vi.fn()
const capture = vi.fn()
vi.mock('@lingui/react', () => ({ useLingui: () => ({ i18n: { locale: 'ro' } }) }))
vi.mock('@tanstack/react-router', async (original) => ({ ...await original<typeof import('@tanstack/react-router')>(), useNavigate: () => navigate }))
vi.mock('@/features/entity-search/api/entity-search-api.live', () => ({
  searchEntitiesLive: (...args: readonly unknown[]) => searchEntities(...args),
}))
vi.mock('@/features/landing/api/law-search', async (original) => ({
  ...await original<typeof import('@/features/landing/api/law-search')>(),
  searchLawsLive: (...args: readonly unknown[]) => searchLaws(...args),
}))
vi.mock('@/features/landing/lib/uat-search-directory-loader', () => ({
  loadUatSearchDirectory: () => loadDirectory(),
}))
vi.mock('@/lib/analytics', () => ({ Analytics: {
  EVENTS: { EntitySearchPerformed: 'search', EntitySearchSelected: 'selected' },
  capture: (...args: readonly unknown[]) => capture(...args),
} }))

const COMPANY: EntitySearchHit = {
  id: 'company:14399840', title: 'DANTE INTERNATIONAL SA', docType: 'company',
  href: '/companies/14399840', isExternal: false, identifiers: ['14399840'],
  countyName: null, subtitle: null, snippet: null, roles: ['company'],
  isActive: true, docId: null, docKey: '14399840', url: null, score: null,
}
/**
 * What `searchEntitiesLive` hands the hook, contract fields included (shared
 * search r4): a current initial page with no next page unless a test says
 * otherwise.
 */
const response = (
  hits: readonly EntitySearchHit[] = [COMPANY],
  meta: Partial<EntitySearchResult> = {},
): EntitySearchResult => ({
  query: 'Dante', searchedFor: null, engine: 'meili', degraded: false, estimatedTotalHits: hits.length, facets: [], hits,
  generation: { generationId: 'entities_build_1759593600000_k3x9q2', registryScopeKey: 'onrc:published:41:3:7' },
  companyScope: 'onrc:published:41:3:7',
  companyContribution: 'CURRENT',
  companyContributionReason: null,
  continuation: { candidatesReturned: hits.length, nextOffset: null },
  ...meta,
})
const UNAVAILABLE = {
  generation: null, companyContribution: 'UNAVAILABLE', companyContributionReason: 'control_missing',
} as const
const PARTIAL = {
  generation: { generationId: 'entities_build_1759507200000_p7m2c8', registryScopeKey: 'onrc:published:40:2:7' },
  companyContribution: 'PARTIAL', companyContributionReason: 'generation_scope_stale',
} as const

function uat(cui: string, title: string, countyName = 'SIBIU'): EntitySearchHit {
  return {
    ...COMPANY, id: 'organization_' + cui, docType: 'organization', title, countyName, isUat: true,
    docKey: cui, identifiers: [cui], href: '/entities/' + cui, roles: ['organization'],
  }
}

const SIBIU = uat('4270740', 'MUNICIPIUL SIBIU')
const directory = indexUatSearchDirectory([
  ['4562354', 'Șibot', 'AB', 'commune'],
  ['4270740', 'Sibiu', 'SB', 'municipality'],
  ['4305857', 'Cluj-Napoca', 'CJ', 'municipality'],
  ['12126500', 'Valea Mare', 'CV', 'commune'],
  ['2541754', 'Valea Mare', 'VL', 'commune'],
  ['5010196', 'Valea Mare-Pravăț', 'AG', 'commune'],
  ['4384206', 'Brașov', 'BV', 'municipality'],
  ['4515255', 'Mangalia', 'CT', 'municipality'],
  ['5123780', 'Singureni', 'GR', 'commune'],
  ['5359111', 'Ludești', 'DB', 'commune'],
  ['4505359', 'București Sectorul 1', 'B', 'sector'],
  ['4267117', 'București', 'B', 'municipality'],
])

function setup(debounceMs = 0) {
  const queryClient = createTestQueryClient()
  function Wrapper({ children }: { readonly children: ReactNode }) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  }
  return renderHook((props: { readonly debounceMs: number }) => useSearchResults(props), {
    wrapper: Wrapper, initialProps: { debounceMs },
  })
}
async function search(result: { current: ReturnType<typeof useSearchResults> }, term = 'Dante') {
  act(() => result.current.setTerm(term))
  await waitFor(() => expect(['results', 'empty', 'incomplete', 'error']).toContain(result.current.status.kind))
}
/** A tag chip the text earns, once its vocabulary (loaded on demand) is in. */
async function tagSuggestion(result: { current: ReturnType<typeof useSearchResults> }, tag: string) {
  await waitFor(() => expect(result.current.suggestions.some(filter => filter.entityTag === tag)).toBe(true))
  return result.current.suggestions.find(filter => filter.entityTag === tag)!
}
beforeEach(() => {
  navigate.mockReset(); capture.mockReset(); searchEntities.mockReset()
  searchEntities.mockResolvedValue(response())
  loadDirectory.mockReset().mockResolvedValue(directory)
  searchLaws.mockReset().mockResolvedValue([])
})

describe('landing universal search', () => {
  it('waits for three characters and the debounce', () => {
    const { result } = setup(10_000)
    expect(result.current.status.kind).toBe('idle')
    act(() => result.current.setTerm('Da'))
    expect(result.current.status).toEqual({ kind: 'short', remaining: 1 })
    act(() => result.current.setTerm('Dante'))
    expect(result.current.status.kind).toBe('pending')
    expect(searchEntities).not.toHaveBeenCalled()
    expect(loadDirectory).not.toHaveBeenCalled()
  })
  it('uses universal search with the supported families and cancellation', async () => {
    const { result } = setup()
    await search(result)
    expect(searchEntities).toHaveBeenCalledWith({
      q: 'Dante', docTypes: LANDING_SEARCH_TYPES, limit: 8,
    }, expect.any(AbortSignal))
    expect(LANDING_SEARCH_TYPES).toEqual(['organization', 'company', 'public_enterprise', 'ngo', 'organization_unclassified', 'legal_act', 'ins_dataset'])
    expect(result.current.status).toEqual({ kind: 'results', results: [COMPANY], stale: false, partial: false })
    await search(result, '  Dante  ')
    expect(searchEntities).toHaveBeenCalledTimes(1)
    expect(loadDirectory).toHaveBeenCalledTimes(1)
  })
  it('holds a page about places to the UATs on the server, and keeps that answer apart', async () => {
    const queryClient = createTestQueryClient()
    function Wrapper({ children }: { readonly children: ReactNode }) {
      return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    }
    const places = renderHook(() => useSearchResults({ debounceMs: 0, docTypes: ['organization'], isUat: true, suggestions: false }), { wrapper: Wrapper })
    await search(places.result, 'Cluj')
    expect(searchEntities).toHaveBeenCalledWith({ q: 'Cluj', docTypes: ['organization'], isUat: true, limit: 8 }, expect.any(AbortSignal))
    const all = renderHook(() => useSearchResults({ debounceMs: 0, docTypes: ['organization'], suggestions: false }), { wrapper: Wrapper })
    await search(all.result, 'Cluj')
    expect(searchEntities).toHaveBeenLastCalledWith({ q: 'Cluj', docTypes: ['organization'], limit: 8 }, expect.any(AbortSignal))
    // A field whose tag is `uat` asks the server something else: never served the places field's answer.
    const tagged = renderHook(() => useSearchResults({ debounceMs: 0, docTypes: ['organization'], entityTags: ['uat'], suggestions: false }), { wrapper: Wrapper })
    await search(tagged.result, 'Cluj')
    expect(searchEntities).toHaveBeenLastCalledWith({ q: 'Cluj', docTypes: ['organization'], entityTags: ['uat'], limit: 8 }, expect.any(AbortSignal))
    expect(searchEntities).toHaveBeenCalledTimes(3)
  })
  it.each(['sibiu', 'sib'])('promotes Municipiul Sibiu once for %s with one search request', async (term) => {
    const liveSibiu = { ...SIBIU, docKey: null }
    searchEntities.mockResolvedValueOnce(response(term === 'sibiu' ? [COMPANY] : [COMPANY, liveSibiu]))
    const { result } = setup()
    await search(result, term)
    await waitFor(() => expect(result.current.results.map(hit => hit.href)).toEqual([SIBIU.href, COMPANY.href]))
    expect(searchEntities).toHaveBeenCalledTimes(1)
    if (term === 'sib') expect(result.current.results[0]).toBe(liveSibiu)
  })
  it('keeps exact namesakes with their counties and reuses the loaded directory', async () => {
    const liveCovasna = { ...uat('12126500', 'COMUNA VALEA MARE'), countyName: null }
    searchEntities.mockResolvedValueOnce(response([COMPANY, liveCovasna]))
    const { result } = setup()
    await search(result, 'valea mare')
    await waitFor(() => expect(result.current.results.map(hit => hit.docKey)).toEqual(['12126500', '2541754', '14399840']))
    expect(result.current.results[0]).toEqual({ ...liveCovasna, countyName: 'Covasna' })
    expect(result.current.results.slice(0, 2).map(hit => hit.countyName)).toEqual(['Covasna', 'Vâlcea'])
    await search(result, 'brasov')
    await waitFor(() => expect(result.current.results[0]).toMatchObject({ title: 'Municipiul Brașov', docKey: '4384206' }))
    expect(loadDirectory).toHaveBeenCalledTimes(1)
    expect(searchEntities).toHaveBeenCalledTimes(2)
  })
  it.each([
    ['mangalia', '4515255', 'MUNICIPIULUI MANGALIA', 'Constanța'],
    ['singureni', '5123780', 'PRIMARIA COMUNEI SINGURENI', 'GIURGIU'],
    ['ludesti', '5359111', 'PRIMĂRIA COMUNEI LUDEȘTI', 'DÂMBOVIȚA'],
  ])('promotes %s and keeps the published title if the API returned it', async (term, cui, title, county) => {
    const candidate = uat(cui, title, county)
    searchEntities.mockResolvedValueOnce(response([COMPANY, candidate]))
    const { result } = setup()
    await search(result, term)
    await waitFor(() => expect(result.current.results).toEqual([candidate, COMPANY]))
  })
  it('promotes București itself ahead of its sectors', async () => {
    const { result } = setup()
    await search(result, 'bucuresti')
    await waitFor(() => expect(result.current.results[0]).toMatchObject({ title: 'Municipiul București', docKey: '4267117' }))
  })
  it('matches a locality name containing a number', async () => {
    const { result } = setup()
    await search(result, 'bucuresti sectorul 1')
    await waitFor(() => expect(result.current.results[0]?.href).toBe('/entities/4505359'))
  })
  it('does not promote a locality mentioned inside a longer query', async () => {
    const { result } = setup()
    await search(result, 'universitatea sibiu')
    expect(result.current.results).toEqual([COMPANY])
  })
  it('promotes the current query after the directory arrives late', async () => {
    let resolveDirectory = (_directory: typeof directory) => {}
    loadDirectory.mockImplementationOnce(() => new Promise<typeof directory>(resolve => { resolveDirectory = resolve }))
    const { result } = setup()
    await search(result, 'sib')
    expect(result.current.isRankingUats).toBe(true)
    expect(result.current.results).toEqual([COMPANY])
    await search(result, 'cluj')
    await waitFor(() => expect(result.current.isCurrent).toBe(true))
    act(() => resolveDirectory(directory))
    await waitFor(() => expect(result.current.results[0]?.href).toBe('/entities/4305857'))
    expect(result.current.isRankingUats).toBe(false)
    expect(loadDirectory).toHaveBeenCalledTimes(1)
  })
  it('releases ordinary search while a slow directory can still promote a late match', async () => {
    let resolveDirectory = (_directory: typeof directory) => {}
    loadDirectory.mockImplementationOnce(() => new Promise<typeof directory>(resolve => { resolveDirectory = resolve }))
    const { result } = setup()
    await search(result, 'cluj')
    expect(result.current.isRankingUats).toBe(true)
    await waitFor(() => expect(result.current.isRankingUats).toBe(false), { timeout: 3500 })
    expect(result.current.results).toEqual([COMPANY])
    act(() => resolveDirectory(directory))
    await waitFor(() => expect(result.current.results[0]?.href).toBe('/entities/4305857'))
  })
  it('uses regular results if loading the directory fails', async () => {
    loadDirectory.mockRejectedValueOnce(new Error('directory unavailable'))
    const { result } = setup()
    await search(result, 'sibiu')
    await waitFor(() => expect(result.current.isRankingUats).toBe(false))
    expect(result.current.results).toEqual([COMPANY])
  })
  it('does not promote a directory row when the live result explicitly says it is not a UAT', async () => {
    const institution = { ...SIBIU, isUat: false }
    searchEntities.mockResolvedValueOnce(response([COMPANY, institution]))
    const { result } = setup()
    await search(result, 'sibiu')
    await waitFor(() => expect(result.current.isRankingUats).toBe(false))
    expect(result.current.results).toEqual([COMPANY, institution])
  })
  it('keeps exact CUI searches on the normal path', async () => {
    searchEntities.mockResolvedValue(response([SIBIU]))
    const { result } = setup()
    await search(result, '4270740')
    expect(searchEntities).toHaveBeenCalledTimes(1)
    expect(loadDirectory).not.toHaveBeenCalled()
    expect(result.current.results).toEqual([SIBIU])
  })
  it('a fixed scope puts no city hall first unless the caller asks for it (the procurement front door)', async () => {
    const docTypes = ['organization', 'public_enterprise', 'company']
    const run = async (uatsFirst?: boolean) => {
      searchEntities.mockResolvedValueOnce(response([COMPANY, SIBIU]))
      const queryClient = createTestQueryClient()
      function Wrapper({ children }: { readonly children: ReactNode }) {
        return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
      }
      const { result } = renderHook(() => useSearchResults({ debounceMs: 0, docTypes, suggestions: false, uatsFirst }), { wrapper: Wrapper })
      await search(result, 'sibiu')
      return result
    }
    const plain = await run()
    expect(plain.current.results.map((hit) => hit.docKey)).toEqual(['14399840', '4270740'])
    expect(loadDirectory).not.toHaveBeenCalled()
    const first = await run(true)
    await waitFor(() => expect(first.current.results.map((hit) => hit.docKey)).toEqual(['4270740', '14399840']))
    expect(loadDirectory).toHaveBeenCalledTimes(1)
  })
  it('sends a caller-fixed scope, keys the cache by it, and offers no chips over it', async () => {
    const queryClient = createTestQueryClient()
    function Wrapper({ children }: { readonly children: ReactNode }) {
      return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    }
    const { result } = renderHook(
      () => useSearchResults({ debounceMs: 0, docTypes: ['company'], suggestions: false }),
      { wrapper: Wrapper },
    )
    await search(result, 'firma Dante')
    expect(searchEntities).toHaveBeenCalledWith({
      q: 'firma Dante', docTypes: ['company'], limit: 8,
    }, expect.any(AbortSignal))
    // `firma` would earn a chip on the landing; over a fixed scope it is text.
    expect(result.current.suggestions).toEqual([])
    // And the tag chips' vocabulary is never fetched for it.
    expect(queryClient.getQueryState(['entity-tag-vocabulary'])?.fetchStatus ?? 'idle').toBe('idle')
    expect(queryClient.getQueryData(['entity-tag-vocabulary'])).toBeUndefined()
    // The scope sits in the key, so the landing's rows for the same term are
    // never served to a field that asked for companies alone.
    expect(
      queryClient.getQueryCache().findAll().map((query) => query.queryKey.slice(0, 3)),
    ).toContainEqual(['landingUniversalSearch', 'company', 'firma Dante'])
  })
  it('sends a caller’s source tag with the request, and keys the cache by it', async () => {
    const queryClient = createTestQueryClient()
    function Wrapper({ children }: { readonly children: ReactNode }) {
      return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    }
    const { result } = renderHook(
      () => useSearchResults({ debounceMs: 0, entityTags: ['source::rnong'], suggestions: false }),
      { wrapper: Wrapper },
    )
    await search(result, '3117/A/2026')
    expect(searchEntities).toHaveBeenCalledWith(
      expect.objectContaining({ q: '3117/A/2026', entityTags: ['source::rnong'], limit: 8 }),
      expect.any(AbortSignal),
    )
    // The same term over the whole index is another answer: the tag sits in the key.
    const keys = queryClient.getQueryCache().findAll({ queryKey: ['landingUniversalSearch'] }).map((query) => String(query.queryKey[1]))
    expect(keys.length).toBeGreaterThan(0)
    expect(keys.every((key) => key.endsWith('|source::rnong'))).toBe(true)
  })
  it('sends a caller’s roles with the request, and keys the cache by them', async () => {
    const queryClient = createTestQueryClient()
    function Wrapper({ children }: { readonly children: ReactNode }) {
      return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    }
    const { result } = renderHook(
      () => useSearchResults({
        debounceMs: 0, docTypes: ['public_enterprise', 'organization'], roles: ['public_enterprise'], suggestions: false,
      }),
      { wrapper: Wrapper },
    )
    await search(result, '10020943')
    expect(searchEntities).toHaveBeenCalledWith({
      q: '10020943', docTypes: ['public_enterprise', 'organization'], roles: ['public_enterprise'], limit: 8,
    }, expect.any(AbortSignal))
    // Without the role the same families hold every institution: another answer, another key.
    expect(
      queryClient.getQueryCache().findAll().map((query) => query.queryKey.slice(0, 3)),
    ).toContainEqual(['landingUniversalSearch', 'public_enterprise,organization|roles:public_enterprise', '10020943'])
  })
  it('keeps a caller’s roles when a chip brings its own, since one more role could only widen them', async () => {
    const queryClient = createTestQueryClient()
    function Wrapper({ children }: { readonly children: ReactNode }) {
      return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    }
    const { result } = renderHook(() => useSearchResults({ debounceMs: 0, roles: ['public_enterprise'] }), { wrapper: Wrapper })
    await search(result, 'pnrr Dante')
    act(() => result.current.addFilter(result.current.suggestions.find(filter => filter.id === 'pnrr')!))
    await waitFor(() =>
      expect(searchEntities).toHaveBeenLastCalledWith(
        expect.objectContaining({ q: 'Dante', roles: ['public_enterprise'] }),
        expect.any(AbortSignal),
      ),
    )
  })
  it('preserves server ordering and omits missing or external destinations', async () => {
    const ngo = { ...COMPANY, id: 'ngo:123', docType: 'ngo', href: '/ngos/123' }
    const plain = { ...COMPANY, id: 'ngo_10860991_x', docType: 'organization_unclassified', href: '' }
    searchEntities.mockResolvedValue(response([
      ngo, COMPANY, { ...COMPANY, href: '' }, plain, { ...COMPANY, href: 'https://example.com', isExternal: true },
    ]))
    const { result } = setup()
    await search(result)
    // A company with no link is a broken row and goes; an organisation no page holds is shown as such.
    expect(result.current.results).toEqual([ngo, COMPANY, plain])
  })
  it('distinguishes empty results from an unavailable engine', async () => {
    searchEntities.mockResolvedValue(response([]))
    const { result } = setup()
    await search(result)
    expect(result.current.status).toEqual({ kind: 'empty', term: 'Dante' })
    searchEntities.mockResolvedValue(response([], {
      engine: 'none', degraded: true, generation: null, companyScope: null,
      companyContribution: 'UNAVAILABLE', companyContributionReason: 'engine_unavailable',
    }))
    act(() => result.current.setTerm('Sibiu'))
    await waitFor(() => expect(result.current.status.kind).toBe('error'))
    expect(result.current.isCurrent).toBe(false)
  })
  it.each([
    ['an unavailable company part', UNAVAILABLE, 'not-current'],
    ['a partial company part', PARTIAL, 'not-current'],
    ['a current page with more candidates', { continuation: { candidatesReturned: 8, nextOffset: 8 } }, 'more'],
  ] as const)('never calls an empty answer with %s "no results"', async (_name, meta, reason) => {
    searchEntities.mockResolvedValue(response([], meta))
    const { result } = setup()
    await search(result)
    expect(result.current.status).toEqual({ kind: 'incomplete', term: 'Dante', reason })
    // Settled and current, so its rows (none) are this term's answer, but no zero is claimed.
    expect(result.current.isCurrent).toBe(true)
  })
  it('keeps independent rows of a non-current answer, with a partial note and the server’s own hits', async () => {
    const institution: EntitySearchHit = {
      ...COMPANY, id: 'organization:4270740', docType: 'organization', href: '/entities/4270740', isActive: null,
      company: null,
    }
    searchEntities.mockResolvedValue(response([institution], UNAVAILABLE))
    const { result } = setup()
    await search(result)
    expect(result.current.status).toEqual({ kind: 'results', results: [institution], stale: false, partial: true })
    // The very object the transport returned: nothing re-derived, activity still unknown.
    expect(result.current.results[0]).toBe(institution)
    expect(result.current.results[0]?.isActive).toBeNull()
  })
  it('keeps a current answer cached, and asks a non-current one again', async () => {
    const queryClient = createTestQueryClient()
    function Wrapper({ children }: { readonly children: ReactNode }) {
      return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    }
    // Each field stays mounted: the test client's gcTime 0 would drop an unwatched entry.
    const searchIn = async (term: string) => {
      const view = renderHook(() => useSearchResults({ debounceMs: 0 }), { wrapper: Wrapper })
      await search(view.result, term)
      return view
    }
    searchEntities.mockResolvedValue(response())
    await searchIn('Dante')
    await searchIn('Dante')
    // A current answer: the second field reads the first one's cache.
    expect(searchEntities).toHaveBeenCalledTimes(1)

    searchEntities.mockResolvedValue(response([], UNAVAILABLE))
    const first = await searchIn('Sibiu')
    expect(first.result.current.status.kind).toBe('incomplete')
    const second = await searchIn('Sibiu')
    // A non-current answer is asked again, not served from the cache as the answer.
    expect(searchEntities).toHaveBeenCalledTimes(3)
    expect(second.result.current.status.kind).toBe('incomplete')
  })
  it('shows a failed re-read of the same term as an error, never its cached rows', async () => {
    const { result } = setup()
    await search(result)
    expect(result.current.status.kind).toBe('results')
    searchEntities.mockRejectedValue(new Error('offline'))
    act(() => result.current.retry())
    await waitFor(() => expect(result.current.status.kind).toBe('error'))
    expect(result.current.isCurrent).toBe(false)
  })
  it('sends a pick as its kind of result only: no entity id (TEL-001, owner 11 December 2026)', () => {
    const { result } = renderHook(() => useEntitySelection())
    act(() => result.current(COMPANY))
    expect(capture).toHaveBeenCalledWith('selected', { doc_type: 'company' })
    expect(JSON.stringify(capture.mock.calls)).not.toContain('14399840')
  })
  it('reports transport errors without substituting sample institutions', async () => {
    searchEntities.mockRejectedValue(new Error('offline'))
    const { result } = setup()
    await search(result)
    expect(result.current.status.kind).toBe('error')
    expect(capture).not.toHaveBeenCalled()
  })
  it('distinguishes invalid input from an unavailable search service', async () => {
    searchEntities.mockRejectedValue(new GraphQLRequestError('Too many terms', {
      graphQLErrors: [{ message: 'Too many terms', extensions: { code: 'INVALID_INPUT' } }],
    }))
    const { result } = setup()
    act(() => result.current.setTerm('one two three four five six seven eight nine ten eleven'))
    await waitFor(() => expect(result.current.status.kind).toBe('invalid'))
    expect(result.current.isCurrent).toBe(false)
    expect(capture).not.toHaveBeenCalled()
  })
  it('makes previous results unselectable during typing and failed requests', async () => {
    const { result, rerender } = setup()
    await search(result)
    rerender({ debounceMs: 10_000 })
    act(() => result.current.setTerm('Sibiu'))
    expect(result.current.status).toMatchObject({ kind: 'results', stale: true })
    expect(result.current.isCurrent).toBe(false)
    searchEntities.mockRejectedValue(new Error('offline'))
    rerender({ debounceMs: 0 })
    await waitFor(() => expect(result.current.status.kind).toBe('error'))
    expect(result.current.isCurrent).toBe(false)
  })
  it('refetches with isUat before pagination and never guesses from subtitles', async () => {
    const uat = { ...COMPANY, id: 'organization:4270740', docType: 'organization', href: '/entities/4270740', isUat: true }
    const { result } = setup()
    await search(result, 'primaria sibiu')
    searchEntities.mockResolvedValue(response([uat]))
    act(() => result.current.addFilter(result.current.suggestions[0]))
    expect(result.current.term).toBe('sibiu')
    await waitFor(() => expect(result.current.status).toEqual({ kind: 'results', results: [uat], stale: false, partial: false }))
    expect(searchEntities).toHaveBeenLastCalledWith(expect.objectContaining({ q: 'sibiu', docTypes: ['organization'], isUat: true }), expect.any(AbortSignal))
    searchEntities.mockResolvedValue(response([COMPANY]))
    act(() => result.current.removeFilter(result.current.filters[0]))
    await waitFor(() => expect(result.current.results.map(hit => hit.href)).toEqual([SIBIU.href, COMPANY.href]))
  })
  it('sends a caller’s tag with a chip’s, never instead of it', async () => {
    const queryClient = createTestQueryClient()
    function Wrapper({ children }: { readonly children: ReactNode }) {
      return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    }
    const { result } = renderHook(() => useSearchResults({ debounceMs: 0, entityTags: ['source::rnong'] }), { wrapper: Wrapper })
    await search(result, 'spital Dante')
    const hospital = await tagSuggestion(result, 'kind::hospital')
    act(() => result.current.addFilter(hospital))
    await waitFor(() =>
      expect(searchEntities).toHaveBeenLastCalledWith(
        expect.objectContaining({ entityTags: ['source::rnong', 'kind::hospital'] }),
        expect.any(AbortSignal),
      ),
    )
  })
  it('refetches tag selection and removal for the same text', async () => {
    const { result } = setup()
    await search(result, 'spital Dante')
    const hospital = await tagSuggestion(result, 'kind::hospital')
    searchEntities.mockResolvedValue(response([]))
    act(() => result.current.addFilter(hospital))
    await waitFor(() => expect(result.current.status).toEqual({ kind: 'empty', term: 'Dante' }))
    expect(searchEntities).toHaveBeenLastCalledWith(expect.objectContaining({ entityTags: ['kind::hospital'] }), expect.any(AbortSignal))
    searchEntities.mockResolvedValue(response([COMPANY]))
    act(() => result.current.removeFilter(result.current.filters[0]))
    await waitFor(() => expect(result.current.results).toEqual([COMPANY]))
    act(() => result.current.reset())
    expect(result.current.status.kind).toBe('idle')
  })
  it('asks for a name when a chip is on and the text is empty', async () => {
    const { result } = setup(10_000)
    act(() => result.current.setTerm('firma'))
    act(() => result.current.addFilter(result.current.suggestions[0]))
    expect(result.current.term).toBe('')
    expect(result.current.status).toEqual({ kind: 'scoped' })
    expect(searchEntities).not.toHaveBeenCalled()
  })
  it('aborts an in-flight request on unmount', async () => {
    searchEntities.mockImplementation(() => new Promise(() => {}))
    const { result, unmount } = setup()
    act(() => result.current.setTerm('Dante'))
    await waitFor(() => expect(searchEntities).toHaveBeenCalledTimes(1))
    const signal = searchEntities.mock.calls[0][1] as AbortSignal
    unmount()
    expect(signal.aborted).toBe(true)
  })
})

describe('acts of the laws’ own search', () => {
  const law = (actId: string, title: string): EntitySearchHit => ({
    ...COMPANY, id: 'law:' + actId, docType: 'legal_act', title, href: '/legislation/acts/' + actId,
    identifiers: [], roles: [], isActive: null, docKey: actId, docId: actId,
  })
  const LAWS = ['1', '2', '3', '4', '5', '6', '7'].map((id) => law(id, 'Legea nr. ' + id + '/2001'))

  it('asks the laws’ search beside the field’s own, and keeps its first five acts apart', async () => {
    searchLaws.mockResolvedValue(LAWS)
    const { result } = setup()
    await search(result)
    expect(searchLaws).toHaveBeenCalledWith('Dante', expect.any(AbortSignal))
    await waitFor(() => expect(result.current.laws).toEqual(LAWS.slice(0, 5)))
    // The field's own answer is what it was: rows, order and count.
    expect(result.current.status).toEqual({ kind: 'results', results: [COMPANY], stale: false, partial: false })
  })
  it('shows each act once: none that the field’s own rows already hold', async () => {
    searchEntities.mockResolvedValue(response([{ ...law('2', 'LEGE nr. 2 din 2001'), id: 'legal_act_2' }]))
    searchLaws.mockResolvedValue(LAWS)
    const { result } = setup()
    await search(result)
    await waitFor(() => expect(result.current.laws.map((hit) => hit.docKey)).toEqual(['1', '3', '4', '5', '6']))
  })
  it('waits for the laws before it says that there is no result', async () => {
    let answer: (laws: readonly EntitySearchHit[]) => void = () => {}
    searchEntities.mockResolvedValue(response([]))
    searchLaws.mockReturnValue(new Promise((resolve) => { answer = resolve }))
    const { result } = setup()
    act(() => result.current.setTerm('Dante'))
    await waitFor(() => expect(searchEntities).toHaveBeenCalled())
    await waitFor(() => expect(result.current.isCurrent).toBe(true))
    expect(result.current.status).toEqual({ kind: 'loading' })
    act(() => answer(LAWS))
    // Nothing but laws: the answer says so, and the acts stand under it.
    await waitFor(() => expect(result.current.status).toEqual({ kind: 'empty', term: 'Dante', lawsFollow: true }))
    expect(result.current.laws).toHaveLength(5)
  })
  it('shows the field’s own answer alone when the laws’ search fails', async () => {
    searchLaws.mockRejectedValue(new Error('down'))
    const { result } = setup()
    await search(result)
    expect(result.current.status).toEqual({ kind: 'results', results: [COMPANY], stale: false, partial: false })
    expect(result.current.laws).toEqual([])
    searchEntities.mockResolvedValue(response([]))
    await search(result, 'Dantes')
    await waitFor(() => expect(result.current.status).toEqual({ kind: 'empty', term: 'Dantes' }))
  })
  it.each([
    ['one kind of thing', { docTypes: ['legal_act'] }],
    ['a source', { entityTags: ['source::rnong'] }],
    ['a role', { roles: ['public_enterprise'] }],
    ['places', { isUat: true }],
  ] as const)('does not ask for a field about %s', async (_name, props) => {
    const queryClient = createTestQueryClient()
    const { result } = renderHook(() => useSearchResults({ debounceMs: 0, ...props }), {
      wrapper: ({ children }: { readonly children: ReactNode }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>,
    })
    await search(result)
    expect(searchLaws).not.toHaveBeenCalled()
    expect(result.current.laws).toEqual([])
  })
  it('does not ask under a chip of another kind', async () => {
    const { result } = setup()
    act(() => result.current.addFilter(getSearchFilter('company')))
    await search(result)
    expect(searchLaws).not.toHaveBeenCalled()
  })
  it('under the Legislație chip, shows every act asked for that the field’s own rows do not hold', async () => {
    searchEntities.mockResolvedValue(response([{ ...law('2', 'LEGE nr. 2 din 2001'), id: 'legal_act_2' }]))
    searchLaws.mockResolvedValue(LAWS)
    const { result } = setup()
    act(() => result.current.addFilter(getSearchFilter('legal_act')))
    await search(result)
    await waitFor(() => expect(result.current.laws.map((hit) => hit.docKey)).toEqual(['1', '3', '4', '5', '6', '7']))
  })
  it('says nothing is missing under the Legislație chip: there the acts are the result', async () => {
    searchEntities.mockResolvedValue(response([]))
    searchLaws.mockResolvedValue(LAWS)
    const { result } = setup()
    act(() => result.current.addFilter(getSearchFilter('legal_act')))
    await search(result)
    await waitFor(() => expect(result.current.laws).toHaveLength(7))
    expect(result.current.status).toEqual({ kind: 'empty', term: 'Dante' })
  })
  it('asks the laws without a company form, which would match any act that names one, and not at all when nothing else is left', async () => {
    const { result } = setup()
    await search(result, 'SC Dante SRL')
    expect(searchEntities).toHaveBeenCalledWith(expect.objectContaining({ q: 'SC Dante SRL' }), expect.any(AbortSignal))
    expect(searchLaws.mock.calls.map(([q]) => q)).toEqual(['Dante'])
    await search(result, 'SC SRL')
    await waitFor(() => expect(searchEntities).toHaveBeenLastCalledWith(expect.objectContaining({ q: 'SC SRL' }), expect.any(AbortSignal)))
    expect(searchLaws).toHaveBeenCalledTimes(1)
  })
  it('asks the laws for the words as typed under the Legislație chip: a law about „SRL-D" is looked for by that name', async () => {
    searchLaws.mockResolvedValue(LAWS)
    const { result } = setup()
    act(() => result.current.addFilter(getSearchFilter('legal_act')))
    await search(result, 'SRL-D')
    await waitFor(() => expect(searchLaws).toHaveBeenCalledWith('SRL-D', expect.any(AbortSignal)))
  })
  it('counts its own rows at once, without waiting for the laws', async () => {
    searchLaws.mockReturnValue(new Promise(() => {}))
    const { result } = setup()
    await search(result)
    expect(capture).toHaveBeenCalledWith('search', { query_len: 5, results_count: 1, has_results: true, filter_count: 0 })
  })
  it('with no row of its own, counts the acts shown once the laws have answered (no id, no text)', async () => {
    let answer: (laws: readonly EntitySearchHit[]) => void = () => {}
    searchEntities.mockResolvedValue(response([]))
    searchLaws.mockReturnValue(new Promise((resolve) => { answer = resolve }))
    const { result } = setup()
    act(() => result.current.setTerm('Dante'))
    await waitFor(() => expect(result.current.isCurrent).toBe(true))
    expect(capture).not.toHaveBeenCalled()
    act(() => answer(LAWS))
    await waitFor(() => expect(capture).toHaveBeenCalledWith('search', { query_len: 5, results_count: 5, has_results: true, filter_count: 0 }))
    expect(capture).toHaveBeenCalledTimes(1)
  })
  it('tells a screen reader of the acts, and that there is nothing else, as the page does', () => {
    expect(announcement({ kind: 'empty', term: 'Dante', lawsFollow: true }, 0, 2)).toBe('Niciun rezultat pentru Dante în afara legislației. 2 acte din căutarea în legislație.')
    // Under the Legislație chip the acts are the result.
    expect(announcement({ kind: 'empty', term: 'Dante' }, 0, 2)).toBe('2 acte din căutarea în legislație.')
    expect(announcement({ kind: 'results', results: [COMPANY], stale: false, partial: false }, 0, 1)).toBe('1 rezultat. Un act din căutarea în legislație.')
    expect(announcement({ kind: 'empty', term: 'Dante' })).toBe('Niciun rezultat.')
  })
})

describe('landing rows and announcements', () => {
  const COMPANY_PART = {
    registryState: 'IN_EDITION', name: 'DANTE INTERNATIONAL SA', nameSource: 'onrc_edition', legalForm: 'SA',
    countyCode: 'IF', countyName: 'Ilfov', active: null, identifiers: [],
  } as const
  const rowText = (entity: EntitySearchHit) =>
    render(<ResultRowContent entity={entity} query="" />).container.textContent ?? ''

  it('shows a company part’s own ONRC county', () => {
    expect(rowText({ ...COMPANY, countyName: 'Ilfov', company: COMPANY_PART })).toContain('Ilfov')
  })
  it('never passes an institution county off as the ONRC county', () => {
    const text = rowText({
      ...COMPANY, docType: 'public_enterprise', countyName: 'Sibiu',
      company: { ...COMPANY_PART, countyCode: null, countyName: null },
    })
    expect(text).toContain('județul instituției: Sibiu')
  })
  it('labels UATs as town halls and formats the administrative county', () => {
    const text = rowText({ ...SIBIU, countyName: 'SIBIU' })
    expect(text).toContain('Primărie · Jud. Sibiu')
  })
  it('keeps București as a municipality in the town hall county line', () => {
    const text = rowText({ ...SIBIU, title: 'Municipiul București', countyName: 'MUNICIPIUL BUCUREȘTI' })
    expect(text).toContain('Primărie · București')
    expect(text).not.toContain('Jud.')
  })
  it('keeps a plain county for an identity without a company part', () => {
    const text = rowText({ ...COMPANY, docType: 'organization', countyName: 'Cluj', company: null })
    expect(text).toContain('Cluj')
    expect(text).not.toContain('județul instituției')
  })
  it('says when a company name is the directory’s, not the edition’s', () => {
    const text = rowText({ ...COMPANY, company: { ...COMPANY_PART, nameSource: 'core_organization' } })
    expect(text).toContain('denumire din directorul platformei, nu din ediția ONRC')
    expect(rowText({ ...COMPANY, company: COMPANY_PART })).not.toContain('denumire din directorul')
  })
  it('never attaches a company part’s name source to a mixed role’s own, different title', () => {
    // A public enterprise whose company part has a directory name that differs from its title.
    const text = rowText({
      ...COMPANY, id: 'pe_10020943_x', docType: 'public_enterprise', title: 'REGIA AUTONOMĂ EXEMPLU',
      href: '/intreprinderi-publice/10020943', identifiers: ['10020943'], countyName: 'Ilfov',
      company: { ...COMPANY_PART, name: 'REGIA AUTONOMA EXEMPLU RA', nameSource: 'core_organization', countyName: null },
    })
    expect(text).toContain('REGIA AUTONOMĂ EXEMPLU')
    expect(text).not.toContain('denumire din directorul platformei')
    // The company name is not drawn on the row, so nothing on it can be its provenance.
    expect(text).not.toContain('REGIA AUTONOMA EXEMPLU RA')
    // Its county is still its institution's, said as such.
    expect(text).toContain('județul instituției: Ilfov')
  })
  it('draws no activity, so an unknown one is never shown as active or inactive', () => {
    const text = rowText({ ...COMPANY, isActive: null, company: COMPANY_PART })
    expect(text).not.toMatch(/inactiv|activ\b/i)
  })
  it('announces an incomplete answer without claiming none, and a partial one as such', () => {
    expect(announcement({ kind: 'incomplete', term: 'Dante', reason: 'not-current' })).toBe('Nu putem spune că nu există rezultate.')
    expect(announcement({ kind: 'results', results: [COMPANY], stale: false, partial: true })).toContain('Partea de firme a căutării nu este la zi.')
    expect(announcement({ kind: 'results', results: [COMPANY], stale: false, partial: false })).not.toContain('Partea de firme')
  })
})

describe('landing selection', () => {
  it.each(['/companies/14399840', '/entities/4270740', '/ins/seturi/POP107D', '/legislation/acts/66150', '/ngos/123', '/public-enterprises/123', '/ngos/registry/3117-A-2026', '/procurement/institutions/123', '/procurement/suppliers/123'])('uses the same English link for clicks and keyboard selection on %s', (href) => {
    const { result } = renderHook(() => useEntitySelection({ locale: 'en' }))
    const link = resultLink(href, 'en')
    expect(link).toEqual({ to: href, search: { lang: 'en' } })
    act(() => result.current({ ...COMPANY, href }))
    expect(navigate).toHaveBeenCalledWith(link)
  })

  it('preserves filters, an explicit language and a destination fragment', () => {
    expect(resultLink('/entities/4270740?year=2024#detail', 'en')).toEqual({ to: '/entities/4270740', search: { year: 2024, lang: 'en' }, hash: 'detail' })
    expect(resultLink('/companies/14399840?lang=ro#detail', 'en')).toEqual({ to: '/companies/14399840', search: { lang: 'ro' }, hash: 'detail' })
  })

  it('reads a result’s filters as before, and a ?name= as its text', () => {
    expect(resultLink('/entities/4270740?year=2024&q=2e3', 'ro')).toEqual({ to: '/entities/4270740', search: { year: 2024, q: 2000 } })
    expect(resultLink('/entities/4270740?name=2e3', 'ro')).toEqual({ to: '/entities/4270740', search: { name: '2e3' } })
  })

  it.each(['/untranslated', '/untranslated?year=2024#detail'])('leaves a custom result destination intact at %s', (href) => {
    expect(resultLink(href, 'en')).toEqual({ to: href })
  })

  it.each([
    ['company', '/companies/14399840'], ['organization', '/entities/4270740'],
    ['ngo', '/ngos/123'], ['public_enterprise', '/intreprinderi-publice/1590082'],
    ['legal_act', '/legislation/acts/66150'],
  ])('uses the mapped %s destination', (docType, href) => {
    const { result } = renderHook(() => useEntitySelection())
    act(() => result.current({ ...COMPANY, docType, href }))
    expect(navigate).toHaveBeenCalledWith({ to: href })
  })
  it('lets an anchor navigate and records the kind of result only (TEL-001: no entity id)', () => {
    const { result } = renderHook(() => useEntitySelection())
    act(() => result.current(COMPANY, { skipNavigate: true }))
    expect(navigate).not.toHaveBeenCalled()
    expect(capture).toHaveBeenCalledWith('selected', { doc_type: 'company' })
  })
  it('ignores missing or unusable destinations', () => {
    const { result } = renderHook(() => useEntitySelection())
    act(() => { result.current(undefined); result.current({ ...COMPANY, href: '' }) })
    expect(navigate).not.toHaveBeenCalled()
    expect(capture).not.toHaveBeenCalled()
  })
})


describe('INS scope transitions', () => {
  const hospital = tagSearchFilters(vocabulary, 'ro').find(filter => filter.entityTag === 'kind::hospital' && !filter.exclude)!
  const excluded = tagSearchFilters(vocabulary, 'ro').find(filter => filter.entityTag === 'kind::school' && filter.exclude)!
  it('replaces entity qualifiers and requests matrix results from the server', async () => {
    const matrix = { ...COMPANY, id: 'ins_dataset_POP107D_digest', docType: 'ins_dataset',
      href: '/ins/seturi/POP107D', docKey: 'POP107D', identifiers: ['POP107D'], roles: [] }
    searchEntities.mockResolvedValue(response([matrix]))
    const { result } = setup()
    act(() => {
      for (const filter of [getSearchFilter('uat'), getSearchFilter('pnrr'), hospital, excluded]) result.current.addFilter(filter)
      result.current.setTerm('INS populație')
    })
    act(() => result.current.addFilter(result.current.suggestions.find(filter => filter.id === 'ins_dataset')!))
    expect(result.current.filters.map(filter => filter.id)).toEqual(['ins_dataset'])
    expect(result.current.term).toBe('populație')
    await waitFor(() => expect(result.current.isCurrent).toBe(true))
    expect(searchEntities).toHaveBeenLastCalledWith({ q: 'populație', docTypes: ['ins_dataset'], limit: 8 }, expect.any(AbortSignal))
    expect(result.current.results).toEqual([matrix])
    act(() => result.current.removeFilter(result.current.filters[0]))
    await waitFor(() => expect(searchEntities).toHaveBeenCalledWith({ q: 'populație', docTypes: LANDING_SEARCH_TYPES, limit: 8 }, expect.any(AbortSignal)))
  })
  it.each([getSearchFilter('uat'), getSearchFilter('pnrr'), getSearchFilter('public_enterprise'), hospital, excluded])('leaves INS when selecting $id', filter => {
    const { result } = setup()
    act(() => result.current.addFilter(getSearchFilter('ins_dataset')))
    act(() => result.current.addFilter(filter))
    expect(result.current.filters).toEqual([filter])
  })
})
