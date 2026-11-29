import { beforeEach, describe, expect, it, vi } from 'vitest'
import { countyMayorRacesResponseSchema } from '@/schemas/elections-results'
import { LOCAL_2024 } from '../lib/mandates'
import fixture from '../lib/fixtures/local-2024-mayor-races.json'

const graphqlQuery = vi.hoisted(() => vi.fn())
vi.mock('@/lib/graphql/graphql-client', () => ({ graphqlQuery }))

const { fetchCountyMayorRaces, fetchCountyCouncil } = await import('./elections-analytics-api')

const CLUJ = countyMayorRacesResponseSchema.parse(fixture.CJ)
const items = CLUJ.electionContests.items
const pageOf = (slice: typeof items, hasMore: boolean, total = items.length) => ({ electionContests: { total, hasMore, items: slice } })

beforeEach(() => graphqlQuery.mockReset())

describe('fetchCountyMayorRaces', () => {
  it('reads a county’s pages one after another, in order, and folds them as one list', async () => {
    graphqlQuery.mockResolvedValueOnce(pageOf(items.slice(0, 50), true)).mockResolvedValueOnce(pageOf(items.slice(50), false))
    const result = await fetchCountyMayorRaces('CJ')
    expect(graphqlQuery.mock.calls.map((call) => (call[1] as { page: number }).page)).toEqual([1, 2])
    expect(graphqlQuery.mock.calls[0]?.[1]).toMatchObject({ filter: { offices: { in: ['mayor'] }, countyCodes: { in: ['CJ'] } } })
    expect(result.races.map((race) => race.siruta)).toEqual(items.map((item) => item.jurisdiction.sirutaCode))
  })

  it('fails a read whose pages changed under it: a repeated place, or pages that do not add up to the total', async () => {
    graphqlQuery.mockResolvedValueOnce(pageOf(items.slice(0, 50), true)).mockResolvedValueOnce(pageOf(items.slice(49), false))
    await expect(fetchCountyMayorRaces('CJ')).rejects.toThrow(/changed while they were read/u)
    graphqlQuery.mockReset().mockResolvedValueOnce(pageOf(items.slice(0, 50), true)).mockResolvedValueOnce(pageOf(items.slice(50, 80), false))
    await expect(fetchCountyMayorRaces('CJ')).rejects.toThrow(/changed while they were read/u)
  })

  it('fails a county with more pages than any county has, rather than show part of it', async () => {
    graphqlQuery.mockResolvedValue(pageOf(items.slice(0, 1), true, 999))
    await expect(fetchCountyMayorRaces('CJ')).rejects.toThrow(/More than 4 pages/u)
    expect(graphqlQuery).toHaveBeenCalledTimes(4)
  })
})

describe('council mandate lookup', () => {
  it.each([
    ['B', 'general_council', 'uat:179132'],
    ['CJ', 'county_council', 'county:CJ'],
  ])('opens the council at the correct jurisdiction for %s', async (county, office, scopeKey) => {
    graphqlQuery.mockResolvedValueOnce({ electionResult: null })
    expect(await fetchCountyCouncil(county)).toEqual({ first: null, second: null })
    expect(graphqlQuery).toHaveBeenCalledWith(
      expect.stringContaining('office: $office'),
      { occurrenceKey: LOCAL_2024, office, scopeKey, contestKey: `${LOCAL_2024}:${office}:${scopeKey}` },
      expect.objectContaining({ operationName: 'ElectionsCountyCouncil' }),
    )
  })
})
