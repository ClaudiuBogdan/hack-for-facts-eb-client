import { beforeEach, describe, expect, it, vi } from 'vitest'

import { GraphQLRequestError } from '@/lib/graphql/graphql-client'
import { GROUP_IDENTITY_QUERY } from './group-queries'

const mocks = vi.hoisted(() => ({ searchEntitiesLive: vi.fn(), searchEntities: vi.fn(), graphqlQuery: vi.fn() }))
vi.mock('@/features/entity-search/api/entity-search-api.live', () => ({ searchEntitiesLive: mocks.searchEntitiesLive }))
vi.mock('@/lib/api/entities', () => ({ searchEntities: mocks.searchEntities }))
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
    expect(mocks.searchEntitiesLive).toHaveBeenCalledWith({ q: 'florești cluj', docTypes: ['organization'], limit: 8 }, signal)
    expect(mocks.graphqlQuery).toHaveBeenCalledWith(GROUP_IDENTITY_QUERY, { filter: { cui: { in: ['4485391', '4485243'] } }, limit: 100 }, { signal, auth: 'none' })
    expect(mocks.searchEntities).not.toHaveBeenCalled()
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
  })
})
