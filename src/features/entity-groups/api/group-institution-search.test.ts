import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { EntitySearchWithheldError } from '@/features/entity-search/api/search-withheld-error'
import { GraphQLRequestError } from '@/lib/graphql/graphql-client'
import { isTimeoutReason } from '@/lib/ssr/deadline-signal'
import { GROUP_IDENTITY_QUERY } from './group-queries'

const mocks = vi.hoisted(() => ({ searchEntitiesLive: vi.fn(), searchEntities: vi.fn(), graphqlQuery: vi.fn(), info: vi.fn(), warn: vi.fn() }))
vi.mock('@/lib/logger', () => ({ createLogger: () => ({ info: mocks.info, warn: mocks.warn, error: vi.fn() }) }))
vi.mock('@/features/entity-search/api/entity-search-api.live', () => ({ searchEntitiesLive: mocks.searchEntitiesLive }))
vi.mock('@/lib/api/entities', () => ({ searchEntities: mocks.searchEntities }))
/** What the rule is told is a personal code: no valid one is written here (repository rule). */
const PERSONAL = '12345678901'
vi.mock('@/lib/privacy/cnp', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/privacy/cnp')>()),
  holdsValidCnp: (text: string) => text.includes(PERSONAL),
}))
vi.mock('@/lib/graphql/graphql-client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/graphql/graphql-client')>()),
  graphqlQuery: mocks.graphqlQuery,
}))

const { searchGroupInstitutions } = await import('./group-institution-search')

const hits = (...identifiers: readonly (readonly string[])[]) => ({ degraded: false, hits: identifiers.map((entry) => ({ identifiers: entry })) })
const node = (cui: string, name: string, territory: unknown = null) => ({ node: { cui, name, isUat: true, category: 'uat_commune', territorialSirutaCode: null, territory } })
const list = (...edges: readonly ReturnType<typeof node>[]) => ({ referencePublicEntities: { edges } })

const APAHIDA = { cui: '4485243', name: 'COMUNA APAHIDA', is_uat: true, uat: { name: 'APAHIDA', county_name: 'CLUJ' } }
const SHARED = [{ cui: '4305857', name: 'MUNICIPIUL CLUJ-NAPOCA' }]

beforeEach(() => {
  for (const mock of Object.values(mocks)) mock.mockReset()
  mocks.searchEntities.mockResolvedValue(SHARED)
})

describe('searchGroupInstitutions', () => {
  it('keeps the search’s order, with the names and places of the public list', async () => {
    mocks.searchEntitiesLive.mockResolvedValue(hits(['4485391'], ['RO4485243'], ['4485391']))
    mocks.graphqlQuery.mockResolvedValue(list(node('4485243', 'COMUNA APAHIDA', { name: 'APAHIDA', countyName: 'CLUJ' }), node('4485391', 'COMUNA FLORESTI')))
    const { signal } = new AbortController()

    const found = await searchGroupInstitutions('florești cluj', 8, signal)

    expect(found.map((entity) => entity.cui)).toEqual(['4485391', '4485243'])
    expect(found[1]).toEqual(APAHIDA)
    expect(mocks.searchEntitiesLive).toHaveBeenCalledWith({ q: 'florești cluj', docTypes: ['organization'], limit: 8 }, expect.any(AbortSignal))
    expect(mocks.graphqlQuery).toHaveBeenCalledWith(GROUP_IDENTITY_QUERY, { filter: { cui: { in: ['4485391', '4485243'] } }, limit: 100 }, { signal, auth: 'none' })
    // Only the main search has a deadline: the list read takes the query's own signal.
    expect(mocks.graphqlQuery.mock.calls[0]?.[2].signal).toBe(signal)
    expect(mocks.searchEntities).not.toHaveBeenCalled()
    expect(mocks.warn).not.toHaveBeenCalled()
  })

  it.each([
    ['the locality', { name: null, countyName: 'CLUJ' }],
    ['the county', { name: 'APAHIDA', countyName: null }],
    ['the territory', null],
  ])('shows no place when the list lacks %s', async (_, territory) => {
    mocks.searchEntitiesLive.mockResolvedValue(hits(['4485243']))
    mocks.graphqlQuery.mockResolvedValue(list(node('4485243', 'COMUNA APAHIDA', territory)))
    expect(await searchGroupInstitutions('apahida', 8)).toEqual([{ ...APAHIDA, uat: null }])
  })

  it('drops a code that is not on the public list, and a result without a code', async () => {
    mocks.searchEntitiesLive.mockResolvedValue(hits(['999999991'], [], ['J12/1/1991'], ['4485243']))
    mocks.graphqlQuery.mockResolvedValue(list(node('4485243', 'COMUNA APAHIDA')))
    expect((await searchGroupInstitutions('apahida', 8)).map((entity) => entity.cui)).toEqual(['4485243'])
  })

  it('answers nothing without reading the list when the search finds nothing', async () => {
    mocks.searchEntitiesLive.mockResolvedValue(hits())
    expect(await searchGroupInstitutions('xyzxyz', 8)).toEqual([])
    expect(mocks.graphqlQuery).not.toHaveBeenCalled()
    expect(mocks.searchEntities).not.toHaveBeenCalled()
  })

  it.each([
    ['fails', () => Promise.reject(new GraphQLRequestError('down', { status: 503 }))],
    ['answers from its reduced outage mode', () => Promise.resolve({ ...hits(['4485243']), degraded: true })],
  ])('asks the shared search once when the main search %s', async (_, answer) => {
    mocks.searchEntitiesLive.mockImplementation(answer)
    expect(await searchGroupInstitutions('cluj', 8, new AbortController().signal)).toEqual(SHARED)
    expect(mocks.searchEntities).toHaveBeenCalledTimes(1)
    expect(mocks.searchEntities).toHaveBeenCalledWith('cluj', 8)
    expect(mocks.graphqlQuery).not.toHaveBeenCalled()
  })

  it('lets a failed list read fail: the shared search reads the same list', async () => {
    mocks.searchEntitiesLive.mockResolvedValue(hits(['4485243']))
    mocks.graphqlQuery.mockRejectedValue(new Error('down'))
    await expect(searchGroupInstitutions('apahida', 8)).rejects.toThrow('down')
    expect(mocks.searchEntities).not.toHaveBeenCalled()
  })

  it.each([['RO4305857'], ['RO 4305857'], [' ro4305857 '], ['04305857']])('asks both searches with the code itself for „%s"', async (term) => {
    mocks.searchEntitiesLive.mockResolvedValue({ ...hits(), degraded: true })
    await searchGroupInstitutions(term, 8)
    expect(mocks.searchEntitiesLive.mock.calls[0]?.[0]).toMatchObject({ q: '4305857' })
    expect(mocks.searchEntities).toHaveBeenCalledWith('4305857', 8)
  })

  it.each([[PERSONAL], [`RO ${PERSONAL}`], [`popescu ${PERSONAL}`]])('asks nobody for a text with a personal code in it, and finds nothing (%#)', async (term) => {
    mocks.searchEntitiesLive.mockResolvedValue(hits(['4485243']))
    expect(await searchGroupInstitutions(term, 8)).toEqual([])
    expect(mocks.searchEntitiesLive).not.toHaveBeenCalled()
    expect(mocks.searchEntities).not.toHaveBeenCalled()
    expect(mocks.graphqlQuery).not.toHaveBeenCalled()
  })

  it('asks both searches with any other term as typed', async () => {
    mocks.searchEntitiesLive.mockResolvedValue({ ...hits(), degraded: true })
    await searchGroupInstitutions('Școala 12 Roșia', 8)
    expect(mocks.searchEntitiesLive.mock.calls[0]?.[0]).toMatchObject({ q: 'Școala 12 Roșia' })
    expect(mocks.searchEntities).toHaveBeenCalledWith('Școala 12 Roșia', 8)
  })

  it.each([
    // The transport has reported its own failure: a second event would say nothing new.
    ['info', 'GraphQLRequestError', new GraphQLRequestError('nothing for cluj', { status: 503 })],
    // An answer that cannot be read is reported by nobody else.
    ['warn', 'EntitySearchWithheldError', new EntitySearchWithheldError('unreadable')],
  ] as const)('leaves a trace as %s for a %s: the name, never the term', async (level, name, error) => {
    mocks.searchEntitiesLive.mockRejectedValue(error)
    await searchGroupInstitutions('cluj', 8)
    const calls = [...mocks.info.mock.calls, ...mocks.warn.mock.calls]
    expect(calls).toHaveLength(1)
    expect(mocks[level]).toHaveBeenCalledTimes(1)
    expect(calls[0]?.[1]).toEqual({ error: name })
    expect(JSON.stringify(calls)).not.toContain('cluj')
  })

  it('leaves no trace for a degraded answer', async () => {
    mocks.searchEntitiesLive.mockResolvedValue({ ...hits(), degraded: true })
    await searchGroupInstitutions('cluj', 8)
    expect(mocks.info).not.toHaveBeenCalled()
    expect(mocks.warn).not.toHaveBeenCalled()
  })

  it.each([
    ['during the main search', () => Promise.reject(new DOMException('aborted', 'AbortError'))],
    ['as a degraded answer arrives', () => Promise.resolve({ ...hits(), degraded: true })],
  ])('passes an abort on, without the shared search: %s', async (_, answer) => {
    const controller = new AbortController()
    mocks.searchEntitiesLive.mockImplementation(() => {
      controller.abort()
      return answer()
    })
    await expect(searchGroupInstitutions('cluj', 8, controller.signal)).rejects.toMatchObject({ name: 'AbortError' })
    expect(mocks.searchEntities).not.toHaveBeenCalled()
    expect(mocks.warn).not.toHaveBeenCalled()
  })

  it('passes on an abort during the shared search, which cannot be cancelled', async () => {
    const controller = new AbortController()
    mocks.searchEntitiesLive.mockResolvedValue({ ...hits(), degraded: true })
    mocks.searchEntities.mockImplementation(() => {
      controller.abort()
      return Promise.resolve(SHARED)
    })
    await expect(searchGroupInstitutions('cluj', 8, controller.signal)).rejects.toMatchObject({ name: 'AbortError' })
  })

  it('passes on an abort during the list read, without the shared search', async () => {
    const controller = new AbortController()
    mocks.searchEntitiesLive.mockResolvedValue(hits(['4485243']))
    mocks.graphqlQuery.mockImplementation((_query: string, _variables: unknown, { signal }: { readonly signal: AbortSignal }) => {
      controller.abort()
      return Promise.reject(signal.reason as Error)
    })
    await expect(searchGroupInstitutions('cluj', 8, controller.signal)).rejects.toMatchObject({ name: 'AbortError' })
    expect(mocks.searchEntities).not.toHaveBeenCalled()
  })

  describe('a main search that does not answer', () => {
    beforeEach(() => {
      vi.useFakeTimers()
      // As the transport ends a request: a deadline is a failed read, an abort travels on as it came.
      mocks.searchEntitiesLive.mockImplementation(
        (_input: unknown, signal: AbortSignal) =>
          new Promise((_resolve, reject) => {
            signal.addEventListener('abort', () => reject(isTimeoutReason(signal.reason) ? new GraphQLRequestError('timed out', { timedOut: true }) : signal.reason))
          }),
      )
    })
    afterEach(() => {
      vi.useRealTimers()
    })

    it('is given 3 s, then the shared search is asked once with the same term', async () => {
      const found = searchGroupInstitutions('cluj', 8, new AbortController().signal)
      await vi.advanceTimersByTimeAsync(2_999)
      expect(mocks.searchEntities).not.toHaveBeenCalled()
      await vi.advanceTimersByTimeAsync(1)
      expect(await found).toEqual(SHARED)
      expect(mocks.searchEntities).toHaveBeenCalledTimes(1)
      expect(mocks.searchEntities).toHaveBeenCalledWith('cluj', 8)
      expect(mocks.info).toHaveBeenCalledTimes(1)
      expect(mocks.warn).not.toHaveBeenCalled()
    })

    it('ends with an abort that comes before the deadline, without the shared search', async () => {
      const controller = new AbortController()
      const outcome = searchGroupInstitutions('cluj', 8, controller.signal).catch((error: unknown) => error)
      await vi.advanceTimersByTimeAsync(1_000)
      controller.abort()
      expect(await outcome).toMatchObject({ name: 'AbortError' })
      await vi.advanceTimersByTimeAsync(5_000)
      expect(mocks.searchEntities).not.toHaveBeenCalled()
      expect(mocks.warn).not.toHaveBeenCalled()
    })
  })
})
