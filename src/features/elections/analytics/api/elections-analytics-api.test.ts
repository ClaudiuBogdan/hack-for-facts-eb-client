import { beforeEach, describe, expect, it, vi } from 'vitest'
import { countyMayorRacesResponseSchema } from '@/schemas/elections-results'
import { LOCAL_2024 } from '../lib/mandates'
import fixture from '../lib/fixtures/local-2024-mayor-races.json'

const graphqlQuery = vi.hoisted(() => vi.fn())
vi.mock('@/lib/graphql/graphql-client', () => ({ graphqlQuery }))

const { fetchCountyMayorRaces, fetchCountyCouncil, fetchMapCounties, fetchCountyTurnout } = await import('./elections-analytics-api')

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

describe('fetchMapCounties', () => {
  const CODES = ['AB', 'AR', 'AG', 'BC', 'BH', 'BN', 'BT', 'BV', 'BR', 'B', 'BZ', 'CS', 'CL', 'CJ', 'CT', 'CV', 'DB', 'DJ', 'GL', 'GR', 'GJ', 'HR', 'HD', 'IL', 'IS', 'IF', 'MM', 'MH', 'MS', 'NT', 'OT', 'PH', 'SM', 'SJ', 'SB', 'SV', 'TR', 'TM', 'TL', 'VS', 'VL', 'VN']
  const tallies = [{ measure: 'votes', allocationPhase: 'none', value: '10', status: 'VERIFIED', competitor: { kind: 'party', actorKey: 'partidul-social-democrat', label: 'PSD' } }]

  it('reads the Chamber’s 42 county contests in one request, a county that serves nothing kept as missing', async () => {
    graphqlQuery.mockResolvedValueOnce(Object.fromEntries(CODES.map((code) => [`c_${code}`, code === 'SV' ? null : { tallies }])))
    const map = await fetchMapCounties('c2024')
    expect(graphqlQuery).toHaveBeenCalledTimes(1)
    expect(map.counties).toHaveLength(41)
    expect(map.counties.some((county) => county.code === 'SV')).toBe(false)
  })

  it('fails a Chamber read that leaves a county out, and a county read that is not whole, rather than show gaps', async () => {
    graphqlQuery.mockResolvedValueOnce(Object.fromEntries(CODES.filter((code) => code !== 'CJ').map((code) => [`c_${code}`, { tallies }])))
    await expect(fetchMapCounties('c2020')).rejects.toThrow(/left out a county/u)
    graphqlQuery.mockResolvedValueOnce({ counties: { total: 42, hasMore: false, items: [{ place: { countyCode: 'CJ' }, tallies }] } })
    await expect(fetchMapCounties('eu2024')).rejects.toThrow(/not whole \(1 of 42\)/u)
  })
})

describe('fetchCountyTurnout', () => {
  const day = (codes: readonly string[], total = codes.length) => ({ total, hasMore: false, items: codes.map((code) => ({ place: { countyCode: code }, turnout: [], participation: { percent: '50.00' } })) })

  it('fails a day whose counties are short or repeated, rather than show a county as having no rate', async () => {
    const whole = { eu2024: day(['AB', 'CJ']), lc2024: day(['AB', 'CJ']), p2024: day(['AB', 'CJ']), p2025a: day(['AB', 'CJ']), p2025b: day(['AB', 'CJ']) }
    graphqlQuery.mockResolvedValueOnce(whole)
    await expect(fetchCountyTurnout()).resolves.toMatchObject({ p2025b: { rates: [{ code: 'AB' }, { code: 'CJ' }] } })
    graphqlQuery.mockResolvedValueOnce({ ...whole, p2025b: day(['AB'], 2) })
    await expect(fetchCountyTurnout()).rejects.toThrow(/p2025b is not whole \(1 of 2\)/u)
    graphqlQuery.mockResolvedValueOnce({ ...whole, p2025a: day(['AB', 'AB']) })
    await expect(fetchCountyTurnout()).rejects.toThrow(/p2025a is not whole/u)
  })
})
