import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { countyMayorRacesResponseSchema } from '@/schemas/elections-results'
import { mapLinesOf, placeShare } from '../lib/party-map'
import { LOCAL_2024 } from '../lib/mandates'
import { COUNTY_DAYS } from '../lib/turnout-days'
import fixture from '../lib/fixtures/local-2024-mayor-races.json'

const graphqlQuery = vi.hoisted(() => vi.fn())
vi.mock('@/lib/graphql/graphql-client', () => ({ graphqlQuery }))

const { fetchCountyMayorRaces, fetchCountyCouncil, fetchMapCounties, fetchPresidentMap, fetchCountyTurnout, fetchReferendums, fetchReferendumCounties } = await import('./elections-analytics-api')

const CLUJ = countyMayorRacesResponseSchema.parse(fixture.CJ)
const items = CLUJ.electionContests.items
const pageOf = (slice: typeof items, hasMore: boolean, total = items.length) => ({ electionContests: { total, hasMore, items: slice } })

beforeEach(() => { graphqlQuery.mockReset() })

describe('fetchCountyMayorRaces', () => {
  it('reads a county’s pages one after another, in order, and folds them as one list', async () => {
    graphqlQuery.mockResolvedValueOnce(pageOf(items.slice(0, 50), true)).mockResolvedValueOnce(pageOf(items.slice(50), false))
    const result = await fetchCountyMayorRaces('CJ')
    expect(graphqlQuery.mock.calls.map((call) => (call[1] as { page: number }).page)).toEqual([1, 2])
    expect(graphqlQuery.mock.calls[0]?.[1]).toMatchObject({ filter: { offices: { in: ['mayor'] }, countyCodes: { in: ['CJ'] } } })
    expect(graphqlQuery.mock.calls[0]?.[0]).toContain('votes competitor { kind actorKey label }')
    expect(result.races.map((race) => race.siruta)).toEqual(items.map((item) => item.jurisdiction.sirutaCode))
  })

  it('reads the chosen year’s ballot day, 2024 when none is given', async () => {
    graphqlQuery.mockResolvedValueOnce(pageOf(items, false)).mockResolvedValueOnce(pageOf(items, false))
    await fetchCountyMayorRaces('CJ', 'ro:local:2012:2012-06-10')
    expect(graphqlQuery.mock.calls[0]?.[1]).toMatchObject({ occurrenceKey: 'ro:local:2012:2012-06-10' })
    await fetchCountyMayorRaces('CJ')
    expect(graphqlQuery.mock.calls[1]?.[1]).toMatchObject({ occurrenceKey: LOCAL_2024 })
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
    const psd = { ...tallies[0]!, value: '40', share: { percent: '20.00', denominator: '200' } }
    const usr = { ...psd, value: '10', share: null, competitor: { kind: 'party', actorKey: 'uniunea-salvati-romania', label: 'USR' } }
    graphqlQuery.mockResolvedValueOnce({
      ...Object.fromEntries(CODES.map((code) => [`c_${code}`, code === 'SV' ? null : { tallies: [psd, usr] }])),
      n: { tallies: [{ ...psd, value: '2000', share: null }, { ...usr, value: '3000' }] },
    })
    const map = await fetchMapCounties('c2024')
    expect(mapLinesOf(map)).toEqual(['usr', 'psd'])
    expect(placeShare(map.counties[0]!, 'psd')).toBe(0.2)
    expect(graphqlQuery).toHaveBeenCalledTimes(1)
    expect(graphqlQuery.mock.calls[0]?.[0]).toContain('scopeKey: "national"')
    expect(graphqlQuery.mock.calls[0]?.[0]).toContain('share { percent denominator }')
    expect(map.counties).toHaveLength(41)
    expect(map.counties.some((county) => county.code === 'SV')).toBe(false)
  })

  it.each([
    ['s2020', 'senate', 'ro:parliamentary:2020:2020-12-06'],
    ['m2004b', 'mayor', 'ro:local:2004:2004-06-20'],
    ['lc2016', 'local_council', 'ro:local:2016:2016-06-05'],
  ] as const)('reads the ballot-specific office for %s and retains its reviewed actor identity', async (ballot, office, occurrenceKey) => {
    graphqlQuery.mockResolvedValueOnce({ n: { tallies }, counties: { total: 0, hasMore: false, items: [] } })
    expect((await fetchMapCounties(ballot)).actors).toMatchObject({ psd: ['partidul-social-democrat'] })
    expect(graphqlQuery.mock.calls[0][1]).toEqual({ occurrenceKey, office })
  })
  it('fails a Chamber read that leaves a county out, and a county read that is not whole, rather than show gaps', async () => {
    graphqlQuery.mockResolvedValueOnce(Object.fromEntries(CODES.filter((code) => code !== 'CJ').map((code) => [`c_${code}`, { tallies }])))
    await expect(fetchMapCounties('c2020')).rejects.toThrow(/left out a county/u)
    graphqlQuery.mockResolvedValueOnce({ counties: { total: 42, hasMore: false, items: [{ place: { countyCode: 'CJ' }, tallies }] } })
    await expect(fetchMapCounties('eu2024')).rejects.toThrow(/not whole \(1 of 42\)/u)
  })

  it('reads a year’s county councils in one request: the 41 county contests, and București’s General Council under B', async () => {
    graphqlQuery.mockResolvedValueOnce(Object.fromEntries(CODES.map((code) => [`c_${code}`, code === 'SV' ? null : { tallies }])))
    const map = await fetchMapCounties('cj2016')
    const [query, variables, options] = graphqlQuery.mock.calls[0] as [string, unknown, { operationName: string }]
    expect(options.operationName).toBe('ElectionsCountyCouncilCounties')
    expect(variables).toEqual({ occurrenceKey: 'ro:local:2016:2016-06-05' })
    expect(query).toContain('c_B: electionResult(occurrenceKey: $occurrenceKey, office: "general_council", scopeKey: "uat:179132", contestKey: "ro:local:2016:2016-06-05:general_council:uat:179132")')
    expect(query).toContain('c_CJ: electionResult(occurrenceKey: $occurrenceKey, office: "county_council", scopeKey: "county:CJ", contestKey: "ro:local:2016:2016-06-05:county_council:county:CJ")')
    expect(map.ballot).toBe('cj2016')
    expect(map.counties).toHaveLength(41)
    graphqlQuery.mockResolvedValueOnce(Object.fromEntries(CODES.filter((code) => code !== 'B').map((code) => [`c_${code}`, { tallies }])))
    await expect(fetchMapCounties('cj2004')).rejects.toThrow(/left out a county/u)
  })
})

describe('fetchPresidentMap', () => {
  const vote = (label: string, value: number, kind = 'independent') => ({ measure: 'votes', allocationPhase: 'none', value: String(value), status: 'VERIFIED', competitor: { kind, actorKey: null, label } })

  it('reads a round’s counties and its national result in one request, inside the national contest', async () => {
    graphqlQuery.mockResolvedValueOnce({
      counties: { total: 1, hasMore: false, items: [{ place: { countyCode: 'CJ' }, tallies: [vote('A', 10), vote('B', 5)] }] },
      n: { tallies: [vote('A', 100), vote('B', 50)] },
    })
    const map = await fetchPresidentMap('p2025a')
    const [query, variables, options] = graphqlQuery.mock.calls[0] as [string, unknown, { operationName: string }]
    expect(options.operationName).toBe('ElectionsPresidentCounties')
    expect(variables).toEqual({ occurrenceKey: 'ro:presidential:2025:2025-05-04', contestKey: 'ro:presidential:2025:2025-05-04:president:national' })
    expect(query).toContain('scopeKey: "national"')
    expect(map.candidates.map((candidate) => candidate.label)).toEqual(['A', 'B'])
  })

  it('fails a round whose counties are not whole', async () => {
    graphqlQuery.mockResolvedValueOnce({ counties: { total: 42, hasMore: false, items: [{ place: { countyCode: 'CJ' }, tallies: [vote('A', 10)] }] }, n: null })
    await expect(fetchPresidentMap('p2019b')).rejects.toThrow(/not whole \(1 of 42\)/u)
  })
})

describe('fetchCountyTurnout', () => {
  const day = (codes: readonly string[], total = codes.length) => ({ total, hasMore: false, items: codes.map((code) => ({ place: { countyCode: code }, turnout: [], participation: { percent: '50.00' } })) })

  it('fails a day whose counties are short or repeated, rather than show a county as having no rate', async () => {
    const whole = Object.fromEntries(COUNTY_DAYS.map((key) => [key, day(['AB', 'CJ'])]))
    graphqlQuery.mockResolvedValueOnce(whole)
    await expect(fetchCountyTurnout()).resolves.toMatchObject({ days: { p2025b: { rates: [{ code: 'AB' }, { code: 'CJ' }] } } })
    graphqlQuery.mockResolvedValueOnce({ ...whole, p2025b: day(['AB'], 2) })
    await expect(fetchCountyTurnout()).rejects.toThrow(/p2025b is not whole \(1 of 2\)/u)
    graphqlQuery.mockResolvedValueOnce({ ...whole, p2025a: day(['AB', 'AB']) })
    await expect(fetchCountyTurnout()).rejects.toThrow(/p2025a is not whole/u)
  })
})

describe('the referendums’ reads', () => {
  it('asks every question’s wording and national result in one request', async () => {
    graphqlQuery.mockResolvedValueOnce({ c_r2018: { ballotQuestion: 'Q?' }, n_r2018: null })
    await fetchReferendums()
    expect(graphqlQuery).toHaveBeenCalledTimes(1)
    const [query, , options] = graphqlQuery.mock.calls[0] as [string, unknown, { operationName: string }]
    expect(options.operationName).toBe('ElectionsReferendums')
    expect(query).toContain('c_r2019b: electionContest(contestKey: "ro:referendum:2019:2019-05-26:referendum:q2:national") { ballotQuestion }')
    expect(query).toContain('n_r1991: electionResult(occurrenceKey: "ro:referendum:1991:1991-12-08", office: "referendum:q1", scopeKey: "national", contestKey: "ro:referendum:1991:1991-12-08:referendum:q1:national")')
    expect(query.match(/: electionContest\(/gu)).toHaveLength(10)
  })

  it('reads one question’s counties inside its national contest, and fails a read that is not whole', async () => {
    graphqlQuery.mockResolvedValueOnce({ counties: { total: 42, hasMore: false, items: [] } })
    await expect(fetchReferendumCounties('r2018')).rejects.toThrow(/not whole \(0 of 42\)/u)
    expect(graphqlQuery.mock.calls[0]?.[1]).toEqual({ occurrenceKey: 'ro:referendum:2018:2018-10-06', office: 'referendum:q1', contestKey: 'ro:referendum:2018:2018-10-06:referendum:q1:national' })
  })
})

describe('fetchMayoralties', () => {
  const emptyTable = (date: string, county: string | null) => ({
    occurrenceKey: date, requestedCountyCode: county, office: 'mayor', publicationId: '1', unmatched: { count: 0, placeKeys: [] },
    siruta: [], name: [], countyCode: [], leader: [], tied: [], awarded: [], competitors: [], qualityDefaults: [], qualityExceptions: [],
  })
  it('awaits each edition and reads every date once, with at most four UAT aliases per operation', async () => {
    const { fetchMayoralties } = await import('./elections-analytics-api')
    const operations: string[][] = []
    let active = 0
    graphqlQuery.mockImplementation(async (query: string, vars: Record<string, string>) => {
      expect(++active).toBe(1)
      const aliases = [...query.matchAll(/(\w+): electionUatTable\(occurrenceKey: \$(day\d+)/gu)]
      expect(aliases.length).toBeGreaterThan(0)
      expect(aliases.length).toBeLessThanOrEqual(4)
      expect(vars.county).toBe('CJ')
      operations.push(aliases.map((match) => vars[match[2]]))
      await Promise.resolve()
      active--
      return Object.fromEntries(aliases.map((match) => [match[1], emptyTable(vars[match[2]], vars.county)]))
    })
    await fetchMayoralties('2004-2012', 'CJ')
    expect(operations.flat()).toEqual(['2004-06-06', '2004-06-13', '2004-06-20', '2004-06-27', '2012-06-10', '2012-06-24'].map((date) => `ro:local:${date.slice(0, 4)}:${date}`))
  })

  it.each([undefined, 'CJ'])('replays the supported pairs for scope %s through their requested aliases', async (county) => {
    const { fetchMayoralties } = await import('./elections-analytics-api')
    graphqlQuery.mockImplementation((_query: string, variables: Record<string, string | null>, { operationName }: { operationName: string }) => {
      const stable = JSON.stringify(variables, Object.keys(variables).sort())
      const hash = createHash('sha256').update(stable).digest('hex').slice(0, 12)
      const file = join(process.cwd(), 'tests/fixtures/ssr-api', `${operationName}-${hash}.json.gz`)
      const fixture = JSON.parse(gunzipSync(readFileSync(file)).toString('utf8'))
      expect(fixture).toMatchObject({ operation: operationName, variables })
      return fixture.response.data
    })
    for (const [pair, status] of [['2004-2012', 'changed'], ['2012-2016', 'kept'], ['2016-2024', 'changed']] as const) {
      const comparison = await fetchMayoralties(pair, county)
      expect(comparison?.counties.get('CJ')?.[status]).toBe(1)
      expect(comparison?.places).toHaveLength(county ? 1 : 2)
    }
  })

  it('rejects a partial operation and never queries a pair that requires 2020', async () => {
    const { fetchMayoralties } = await import('./elections-analytics-api')
    expect(await fetchMayoralties('2016-2020', undefined)).toBeNull()
    expect(graphqlQuery).not.toHaveBeenCalled()
    graphqlQuery.mockResolvedValue({})
    await expect(fetchMayoralties('2016-2024', undefined)).rejects.toThrow()
    expect(graphqlQuery).toHaveBeenCalledTimes(1)
  })
})

describe('public locality reads', () => {
  const column = Array.from({ length: 114 }, (_, i) => String(i + 1))
  const table = (date: string) => ({
    occurrenceKey: date, requestedCountyCode: 'SV', office: 'chamber', publicationId: '1', unmatched: { count: 0, placeKeys: [] },
    siruta: column, name: column.map((n) => 'Sat ' + n), countyCode: column.map(() => 'SV'), competitors: [], qualityDefaults: [], qualityExceptions: [],
    ...Object.fromEntries(['leader', 'tied', 'awarded', 'runnerUp', 'leaderVotes', 'runnerUpVotes', 'marginPoints', 'marginVotes', 'competitorCount'].map((key) => [key, column.map(() => null)])),
    registered: column.map(() => '100'), voted: column.map(() => '0'), valid: column, reportedVotes: column, optionVotes: [], participationPercent: column.map((_, i) => i ? null : '0'), actorVotes: [],
  })
  it('reads 114 places for each Chamber date in one public operation, preserving withheld and printed zero rates', async () => {
    const { fetchPlaceTurnout } = await import('./elections-analytics-api')
    graphqlQuery.mockResolvedValue({ d0: table('ro:parliamentary:2020:2020-12-06'), d1: table('ro:parliamentary:2024:2024-12-01') })
    const data = await fetchPlaceTurnout('SV')
    expect(data.c2024).toHaveLength(114)
    expect(data.c2020[0]).toMatchObject({ voted: 0, rate: 0 })
    expect(data.c2024[113]).toMatchObject({ voted: 0, rate: null })
    expect(graphqlQuery).toHaveBeenCalledTimes(1)
    expect(graphqlQuery.mock.calls[0][0].match(/: electionUatTable\(/gu)).toHaveLength(2)
    expect(graphqlQuery.mock.calls[0][2].auth).toBe('none')
  })
  it('reads one requested actor for 114 places and rejects misaligned votes, wrong keys and oversized selections', async () => {
    const { fetchLocalityTable } = await import('./elections-analytics-api')
    const request = { occurrence: 'example', office: 'chamber', county: 'SV', actorKeys: ['partid-exemplu'] }
    const raw = { ...table('example'), actorVotes: [{ actorKey: 'partid-exemplu', votes: column, share: column.map(() => '42.15') }] }
    graphqlQuery.mockResolvedValueOnce({ d0: raw })
    expect(await fetchLocalityTable(request)).toMatchObject({ actorVotes: raw.actorVotes, reportedVotes: column, optionVotes: [] })
    const query = graphqlQuery.mock.calls[0][0]
    expect(query).toMatch(/actorVotes\s*\{\s*actorKey votes share\s*\}/u)
    expect(query).toMatch(/optionVotes\s*\{\s*label votes share\s*\}/u)
    expect(query).toContain('reportedVotes')
    expect(graphqlQuery).toHaveBeenCalledTimes(1)
    expect(graphqlQuery.mock.calls[0][0].match(/: electionUatTable\(/gu)).toHaveLength(1)
    graphqlQuery.mockResolvedValueOnce({ d0: { ...raw, valid: ['0'] } })
    await expect(fetchLocalityTable(request)).rejects.toThrow(/Misaligned/u)
    graphqlQuery.mockResolvedValueOnce({ d0: { ...raw, actorVotes: [] } })
    await expect(fetchLocalityTable(request)).rejects.toThrow(/actor columns/u)
    await expect(fetchLocalityTable({ ...request, actorKeys: column })).rejects.toThrow(/Too many actor/u)
    expect(graphqlQuery).toHaveBeenCalledTimes(3)
  })

  it('replays the exact three locality operations in the current integration questions', async () => {
    const { fetchPlaceTurnout, fetchLocalityTable } = await import('./elections-analytics-api')
    graphqlQuery.mockImplementation((_query: string, variables: Record<string, unknown>, { operationName }: { operationName: string }) => {
      const key = createHash('sha256').update(JSON.stringify(variables, Object.keys(variables).sort())).digest('hex').slice(0, 12)
      const fixture = JSON.parse(gunzipSync(readFileSync(join(process.cwd(), 'tests/fixtures/ssr-api', `${operationName}-${key}.json.gz`))).toString())
      expect(fixture).toMatchObject({ operation: operationName, variables })
      return fixture.response.data
    })
    expect((await fetchPlaceTurnout('CJ')).c2024[0]).toMatchObject({ voted: 60, registered: 100, rate: null })
    expect((await fetchLocalityTable({ occurrence: 'ro:parliamentary:2024:2024-12-01', office: 'chamber', county: 'CJ', actorKeys: ['partidul-social-democrat'] })).actorVotes[0].votes).toEqual(['29'])
    expect((await fetchLocalityTable({ occurrence: LOCAL_2024, office: 'mayor', county: 'CJ', actorKeys: [] })).marginVotes).toEqual(['1'])
  })
  it('serializes overlapping browser reads and skips a cancelled request waiting for its turn', async () => {
    const { fetchLocalityTable } = await import('./elections-analytics-api')
    const request = { occurrence: 'example', office: 'chamber', county: 'SV', actorKeys: [] }
    let finish!: () => void
    const held = new Promise<void>((resolve) => { finish = resolve })
    graphqlQuery.mockImplementation(async () => {
      await held
      return { d0: table('example') }
    })
    const controller = new AbortController()
    const first = fetchLocalityTable(request)
    const cancelled = fetchLocalityTable(request, controller.signal)
    const last = fetchLocalityTable(request)
    controller.abort()
    await Promise.resolve()
    const active = graphqlQuery.mock.calls.length
    finish()
    const outcomes = await Promise.allSettled([first, cancelled, last])
    expect(active).toBe(1)
    expect(outcomes.map((item) => item.status)).toEqual(['fulfilled', 'rejected', 'fulfilled'])
    expect(graphqlQuery).toHaveBeenCalledTimes(2)
  })
  it('only reads page one of the scope index in the analytics API', () => {
    const dir = join(process.cwd(), 'src/features/elections/analytics/api')
    const scopes = readdirSync(dir).filter((file) => file.endsWith('.ts') && !file.endsWith('.test.ts'))
      .flatMap((file) => [...readFileSync(join(dir, file), 'utf8').matchAll(/\belectionResultScopes\s*\(([\s\S]*?)\)\s*\{/gu)])
    expect(scopes.length).toBeGreaterThan(0)
    for (const [, args] of scopes) expect(args).toContain('page: 1,')
  })
})
