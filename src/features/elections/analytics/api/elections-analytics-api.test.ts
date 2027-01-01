import { QueriesObserver, QueryClient } from '@tanstack/react-query'
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { chamberCountiesResponseSchema, countyMayorRacesResponseSchema, placeTurnoutsResponseSchema, scopeCountiesResponseSchema } from '@/schemas/elections-results'
import { chamberCountiesOf, scopeCountiesOf } from '../lib/party-map'
import { LOCAL_2024 } from '../lib/mandates'
import { COUNTY_DAYS } from '../lib/turnout-days'
import fixture from '../lib/fixtures/local-2024-mayor-races.json'
import chamberScopes from '../lib/fixtures/chamber-2024-county-scopes.json'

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

  it.each([
    ['c2012', 'chamber'], ['c2020', 'chamber'], ['c2024', 'chamber'], ['s2020', 'senate'], ['s2024', 'senate'],
  ] as const)('reads %s votes from each county’s own constituency', async (ballot, office) => {
    graphqlQuery.mockResolvedValue(Object.fromEntries(CODES.map(code => ['c_' + code, { tallies }])))
    const map = await fetchMapCounties(ballot)
    const [query, { occurrenceKey }] = graphqlQuery.mock.calls[0]
    for (const code of CODES) expect(query).toContain(`contestKey: "${occurrenceKey}:${office}:county:${code}"`)
    expect(query).toContain('share { percent denominator }')
    expect(map.counties).toHaveLength(42)
    expect(map.actors).toMatchObject({ psd: ['partidul-social-democrat'] })
  })

  it('matches the recorded 2024 constituency vote rows and both turnout counts to the independent SV2 county probe', async () => {
    const replay = (file: string) => JSON.parse(gunzipSync(readFileSync(join('tests/fixtures/ssr-api', file + '.json.gz'))).toString('utf8'))
    const votes = replay('ElectionsChamberCounties-6ae2ebfd8543')
    expect(votes.variables.occurrenceKey).toBe(chamberScopes.occurrenceKey)
    const legacy = chamberCountiesResponseSchema.parse(votes.response.data)
    graphqlQuery.mockResolvedValueOnce(replay('ElectionsCountyTurnout-44136fa355b3').response.data)
    const turnout = await fetchCountyTurnout()
    const files: Record<string, string> = { CJ: '287fdf314eb7', MS: 'd7371855d6f3' }
    for (const scope of chamberScopes.items) {
      const code = scope.place.countyCode
      const old = replay('ElectionsPlacePageTurnout-' + files[code])
      expect(old.variables.county).toBe('county:' + code)
      const contest = placeTurnoutsResponseSchema.parse(old.response.data).chamber2024County!
      expect(scope.participation).toEqual(contest.participation)
      for (const row of scope.turnout) expect(contest.turnout).toContainEqual(expect.objectContaining(row))
      expect(turnout.days.c2024.counts.find(county => county.code === code)).toEqual({
        code, ...Object.fromEntries(scope.turnout.map(row => [row.measure, Number(row.value)])),
      })
      const before = legacy['c_' + code]!.tallies.filter(row => row.measure === 'votes')
      expect(scope.tallies.map(row => row.value).sort()).toEqual(before.map(row => row.value).sort())
    }
    // The probe's rows carry no names. These are read off the recorded answer: whose the two largest counts are.
    const drawn = chamberCountiesOf('c2024', legacy).counties
    const firstTwo = (code: string) => [...drawn.find(county => county.code === code)!.votes].sort((a, b) => b.value - a.value).slice(0, 2).map(({ line, value }) => [line, value])
    expect(firstTwo('CJ')).toEqual([['pnl', 66361], ['usr', 50010]])
    expect(firstTwo('MS')).toEqual([['udmr', 91373], ['aur', 32396]])
  })

  it('preserves constituency votes and reads aggregate turnout for the same publication, including a turnout-only county aggregate', async () => {
    // Two independently specified answers for one synthetic Chamber publication. AB has complete rows through both paths.
    // In CJ the office aggregate supersedes the constituency in resultScopes, even though only turnout was aggregated.
    const vote = (value: string, percent: string, status: string) => ({
      measure: 'votes', allocationPhase: 'none', value, status, share: { percent, denominator: '100' },
      competitor: { kind: 'party', actorKey: 'partidul-social-democrat', label: 'PSD' },
    })
    const count = (measure: string, value: string, status = 'VERIFIED') => ({ measure, value, status, includesDiaspora: false, issues: [] })
    const publication = 'test-chamber-2024'
    const constituencies = {
      ...Object.fromEntries(CODES.map(code => ['c_' + code, null])),
      c_AB: { publicationId: publication, tallies: [vote('38', '38.00', 'SUSPECT')], turnout: [count('voted', '109'), count('registered', '214')], participation: null },
      c_CJ: { publicationId: publication, tallies: [vote('47', '47.00', 'VERIFIED')], turnout: [count('voted', '102', 'UNCHECKED'), count('registered', '200')], participation: null },
    }
    const scopes = { counties: { hasMore: false, total: 2, items: [
      { publicationId: 'test-chamber-2024', place: { countyCode: 'CJ' }, tallies: [], turnout: [count('registered', '200'), count('voted', '102', 'UNCHECKED')], participation: null },
      { publicationId: 'test-chamber-2024', place: { countyCode: 'AB' }, tallies: [vote('38', '38.00', 'SUSPECT')], turnout: [count('registered', '214'), count('voted', '109')], participation: null },
    ] } }
    const days = Object.fromEntries(COUNTY_DAYS.map(key => [key, key === 'c2024' ? scopes.counties : { total: 0, hasMore: false, items: [] }]))
    graphqlQuery.mockImplementation(async (query: string) => {
      if (query.includes('query ElectionsCountyTurnout')) return days
      return query.includes('electionResultScopes(') ? scopes : constituencies
    })

    const legacy = chamberCountiesOf('c2024', chamberCountiesResponseSchema.parse(constituencies))
    const aggregate = scopeCountiesOf('c2024', scopeCountiesResponseSchema.parse(scopes))
    expect(aggregate.counties).toEqual(legacy.counties.filter(county => county.code === 'AB'))
    expect(aggregate.counties[0]).toMatchObject({ whole: 38, verified: false, votes: [{ value: 38, share: 0.38, suspect: true }] })
    const map = await fetchMapCounties('c2024')
    expect(map).toEqual(legacy)
    expect(map.counties.find(row => row.code === 'CJ')).toMatchObject({ whole: 47, verified: true, votes: [{ value: 47, share: 0.47, suspect: false }] })

    const turnout = await fetchCountyTurnout()
    for (const [code, contest] of [['CJ', constituencies.c_CJ], ['AB', constituencies.c_AB]] as const) {
      const scoped = scopes.counties.items.find(item => item.place.countyCode === code)!
      expect(scoped.publicationId).toBe(contest.publicationId)
      expect(scoped.turnout).toEqual([...contest.turnout].reverse())
      expect(turnout.days.c2024.counts.find(row => row.code === code)).toEqual({
        code, voted: Number(contest.turnout[0].value), registered: Number(contest.turnout[1].value),
      })
    }
    expect(turnout.days.c2024.rates).toEqual([])
    expect(turnout.unchecked).toContain('c2024')
  })

  it.each([
    ['m2004b', 'mayor', 'ro:local:2004:2004-06-20'],
    ['lc2016', 'local_council', 'ro:local:2016:2016-06-05'],
  ] as const)('reads the ballot-specific office for %s and retains its reviewed actor identity', async (ballot, office, occurrenceKey) => {
    graphqlQuery.mockResolvedValueOnce({ n: { tallies }, counties: { total: 0, hasMore: false, items: [] } })
    expect((await fetchMapCounties(ballot)).actors).toMatchObject({ psd: ['partidul-social-democrat'] })
    expect(graphqlQuery.mock.calls[0][1]).toEqual({ occurrenceKey, office })
  })
  it('fails a Chamber read that leaves a county out, and a county read that is not whole, rather than show gaps', async () => {
    graphqlQuery.mockResolvedValueOnce(Object.fromEntries(CODES.filter(code => code !== 'CJ').map(code => ['c_' + code, null])))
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
    await fetchMayoralties('2004-2012', 'CJ', undefined, new QueryClient())
    expect(operations.flat()).toEqual(['2004-06-06', '2004-06-13', '2004-06-20', '2004-06-27', '2012-06-10', '2012-06-24'].map((date) => `ro:local:${date.slice(0, 4)}:${date}`))
  })

  it.each([undefined, 'CJ'])('shares five edition reads across all pairs and a single read for scope %s', async (county) => {
    const { fetchMayoralties, mayoraltyEditionQueryOptions } = await import('./elections-analytics-api')
    const client = new QueryClient()
    graphqlQuery.mockImplementation((_query: string, variables: Record<string, string | null>, { operationName }: { operationName: string }) => {
      const stable = JSON.stringify(variables, Object.keys(variables).sort())
      const hash = createHash('sha256').update(stable).digest('hex').slice(0, 12)
      const file = join(process.cwd(), 'tests/fixtures/ssr-api', `${operationName}-${hash}.json.gz`)
      const fixture = JSON.parse(gunzipSync(readFileSync(file)).toString('utf8'))
      expect(fixture).toMatchObject({ operation: operationName, variables })
      return fixture.response.data
    })
    for (const [pair, status] of [['2004-2012', 'changed'], ['2012-2016', 'kept'], ['2016-2020', 'changed'], ['2020-2024', 'kept'], ['2016-2024', 'changed']] as const) {
      const comparison = await fetchMayoralties(pair, county, undefined, client)
      expect(comparison?.counties.get('CJ')?.[status]).toBe(1)
      expect(comparison?.places).toHaveLength(county ? 1 : 2)
    }
    expect(graphqlQuery).toHaveBeenCalledTimes(5)
    const single = await client.fetchQuery(mayoraltyEditionQueryOptions('2020', county))
    expect(single.places.size).toBe(county ? 1 : 2)
    expect(graphqlQuery).toHaveBeenCalledTimes(5)
    await client.fetchQuery(mayoraltyEditionQueryOptions('2020', county ? undefined : 'CJ'))
    expect(graphqlQuery).toHaveBeenCalledTimes(6)
  })

  // Hartă's pair read joins an edition the ranking or the waffles started (review, O-FIX2 §5).
  it('lets a shared edition read finish when its last useQueries observer unmounts mid-read', async () => {
    const { mayoraltyEditionQueryOptions } = await import('./elections-analytics-api')
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    let answer: () => void = () => undefined
    graphqlQuery.mockImplementation((query: string, vars: Record<string, string>) => new Promise((resolve) => {
      const aliases = [...query.matchAll(/(\w+): electionUatTable\(occurrenceKey: \$(day\d+)/gu)]
      answer = () => resolve(Object.fromEntries(aliases.map((match) => [match[1], emptyTable(vars[match[2]], null)])))
    }))
    const options = mayoraltyEditionQueryOptions('2016', undefined)
    // The ranking's observer starts the read, as `useQueries` does; the pair read then waits on the same query.
    const observer = new QueriesObserver(client, [options])
    const unsubscribe = observer.subscribe(() => undefined)
    await vi.waitFor(() => expect(graphqlQuery).toHaveBeenCalledTimes(1))
    const shared = client.fetchQuery(options)
    unsubscribe()
    answer()
    await expect(shared).resolves.toMatchObject({ places: new Map() })
    expect(client.getQueryState(options.queryKey)?.status).toBe('success')
    expect(graphqlQuery).toHaveBeenCalledTimes(1)
    // Kept at least as long as it stays fresh, for the next reader.
    expect(options.gcTime).toBeGreaterThanOrEqual(options.staleTime as number)
  })

  it('rejects a partial operation and never queries an unavailable pair', async () => {
    const { fetchMayoralties } = await import('./elections-analytics-api')
    expect(await fetchMayoralties('2012-2020', undefined, undefined, new QueryClient())).toBeNull()
    expect(graphqlQuery).not.toHaveBeenCalled()
    graphqlQuery.mockResolvedValue({})
    await expect(fetchMayoralties('2016-2024', undefined, undefined, new QueryClient())).rejects.toThrow()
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

  it('replays the locality operations for turnout, party share and both scopes of the gap map', async () => {
    const { fetchPlaceTurnout, fetchLocalityTable } = await import('./elections-analytics-api')
    graphqlQuery.mockImplementation((_query: string, variables: Record<string, unknown>, { operationName }: { operationName: string }) => {
      const key = createHash('sha256').update(JSON.stringify(variables, Object.keys(variables).sort())).digest('hex').slice(0, 12)
      const fixture = JSON.parse(gunzipSync(readFileSync(join(process.cwd(), 'tests/fixtures/ssr-api', `${operationName}-${key}.json.gz`))).toString())
      expect(fixture).toMatchObject({ operation: operationName, variables })
      return fixture.response.data
    })
    expect((await fetchPlaceTurnout('CJ')).c2024[0]).toMatchObject({ voted: 60, registered: 100, rate: null })
    expect((await fetchLocalityTable({ occurrence: 'ro:parliamentary:2024:2024-12-01', office: 'chamber', county: 'CJ', actorKeys: ['partidul-social-democrat'] })).actorVotes[0].votes).toEqual(['29'])
    for (const county of [undefined, 'CJ']) {
      const gaps = await fetchLocalityTable({ occurrence: LOCAL_2024, office: 'mayor', county, actorKeys: [] })
      expect(gaps.siruta).toEqual(['54975', '55357'])
      expect(gaps.marginVotes).toEqual(['1', '2'])
    }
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

it('asks for mandates in every national, scoped and council mandate selection', async () => {
  const { LOCAL_MANDATES_QUERY, COUNTY_COUNCIL_QUERY } = await import('./elections-analytics-api')
  for (const [query, count] of [[LOCAL_MANDATES_QUERY, 5], [COUNTY_COUNCIL_QUERY, 1]] as const) {
    expect(query.match(/tallies\(measures: \["mandates"\]\)/gu)).toHaveLength(count)
  }
})

it('reads county counts for both chambers in 2012, 2020 and 2024 without deriving turnout', async () => {
  const keys = ['c2012', 's2012', 'c2020', 's2020', 'c2024', 's2024']
  const item = { place: { countyCode: 'CJ' }, participation: null, turnout: [
    { measure: 'registered', value: '100', status: 'VERIFIED', issues: ['PROTOCOL_LIST_TOTAL'], includesDiaspora: false },
    { measure: 'voted', value: '0', status: 'VERIFIED', issues: [], includesDiaspora: false },
  ] }
  graphqlQuery.mockResolvedValueOnce(Object.fromEntries(COUNTY_DAYS.map(key => [key, { total: 1, hasMore: false, items: [item] }])))
  const read = await fetchCountyTurnout()
  for (const key of keys) {
    expect(read.days[key]).toMatchObject({ counts: [{ code: 'CJ', voted: 0, registered: 100 }], rates: [], notes: ['protocol-lists'] })
    const selection = graphqlQuery.mock.calls[0][0].split(' ' + key + ': electionResultScopes(')[1]?.split(')')[0]
    expect(selection).toContain(key.startsWith('c') ? 'office: "chamber"' : 'office: "senate"')
    expect(selection).not.toContain('contestKey')
  }
  expect(graphqlQuery).toHaveBeenCalledTimes(1)
})
