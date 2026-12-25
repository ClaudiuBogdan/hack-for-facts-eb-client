import { gunzipSync } from 'node:zlib'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { fetchPlaceBallots, fetchPlaceIdentity, fetchPlaceTurnouts, readPlaceForSsr } from './place-api'
import { placeElections, type PlaceIdentity } from '../lib/place'
import { sentryGraphQLOperation } from '@/lib/sentry-error-context'

const graphqlQuery = vi.hoisted(() => vi.fn())
vi.mock('@/lib/graphql/graphql-client', async (original) => ({ ...await original<typeof import('@/lib/graphql/graphql-client')>(), graphqlQuery }))
const place: PlaceIdentity = { siruta: '179169', countyCode: 'B', countyName: null, name: 'Sectorul 3', shape: 'sector' }

describe('place reads', () => {
  it('requests every ballot exactly once in three independent queries within both GraphQL limits', async () => {
    const asked: string[] = []
    graphqlQuery.mockReset().mockImplementation(async (query: string) => {
      const aliases = [...query.matchAll(/(\w+): electionResult\(/gu)].map(match => match[1])
      const fields = query.slice(query.indexOf('{')).replace(/\([^)]*\)/gu, '').replace(/\w+: /gu, '').match(/\w+/gu)?.length ?? 0
      expect(aliases.length).toBeLessThanOrEqual(50)
      expect(fields).toBeLessThanOrEqual(500)
      if (aliases.includes('mayor2024')) expect(query).toContain('candidate { label }')
      if (aliases.includes('r2003')) expect(query).not.toContain('candidate')
      expect(query).not.toMatch(/actorKey|competitorKey|candidacyKey|reportedLabel/u)
      asked.push(...aliases)
      return Object.fromEntries(aliases.map(key => [key, null]))
    })
    for (const batch of ['base', 'earlier', 'referendums'] as const) await fetchPlaceBallots(place, batch)
    expect(graphqlQuery).toHaveBeenCalledTimes(3)
    expect(asked.sort()).toEqual(placeElections(place).map(e => e.key).sort())
    expect(asked).toContain('r2024c')
  })

  it('asks of every ballot whether it was annulled, within the same limits: an annulled one keeps its votes and its race', async () => {
    graphqlQuery.mockReset().mockImplementation(async (query: string) => {
      const fields = query.slice(query.indexOf('{')).replace(/\([^)]*\)/gu, '').replace(/\w+: /gu, '').match(/\w+/gu)?.length ?? 0
      expect(fields).toBeLessThanOrEqual(500)
      const aliases = [...query.matchAll(/(\w+): electionResult\(([^)]*)\) \{([^\n]*)/gu)]
      for (const [, key, args, asked] of aliases) if (args?.includes('contestKey')) expect(asked, key).toContain('contest { status }')
      return Object.fromEntries(aliases.map(([, key]) => [key, key === 'p2024' ? { turnout: [], participation: null, race: { tied: false }, contest: { status: 'annulled' } } : null]))
    })
    expect((await fetchPlaceTurnouts(place)).p2024).toMatchObject({ annulled: true, race: null })
  })

  it('replays the exact base turnout and each browser batch for the Cluj place page', async () => {
    const cluj = { siruta: '54975', name: 'Cluj-Napoca', countyCode: 'CJ', countyName: 'Cluj', shape: 'locality' } as const
    graphqlQuery.mockReset().mockImplementation(async (query: string, vars: Record<string, string>, { operationName }: { operationName: string }) => {
      const hash = createHash('sha256').update(JSON.stringify(vars, Object.keys(vars).sort())).digest('hex').slice(0, 12)
      const replay = JSON.parse(gunzipSync(readFileSync(`tests/fixtures/ssr-api/${operationName}-${hash}.json.gz`)).toString('utf8'))
      expect(replay).toMatchObject({ operation: operationName, variables: vars })
      expect(Object.keys(replay.response.data).sort()).toEqual([...query.matchAll(/(\w+): electionResult\(/gu)].map(match => match[1]).sort())
      return replay.response.data
    })
    expect((await fetchPlaceTurnouts(cluj)).mayor2024?.voted).toBeGreaterThan(0)
    expect((await fetchPlaceBallots(cluj, 'base')).ballots.mayor2024?.contenders.length).toBeGreaterThan(0)
    expect((await fetchPlaceBallots(cluj, 'earlier')).turnouts?.p2000a?.voted).toBe(0)
    expect((await fetchPlaceBallots(cluj, 'referendums')).ballots.r2019b?.question).toBe('Întrebarea exemplu?')
    // Their documents are written at run time: an error report names each read as the call does.
    for (const [query, , { operationName }] of graphqlQuery.mock.calls) expect(sentryGraphQLOperation(query)).toBe(operationName)
  })

  it('keeps the reporting SIRUTA when an older place has no current name or county', async () => {
    const historical = { placeKey: 'uat:12345', placeType: 'uat', sirutaCode: '12345', name: null, countyCode: null, countyName: null }
    graphqlQuery.mockReset().mockResolvedValueOnce({ electionContest: null }).mockResolvedValueOnce({ r2003: { place: historical } })
    const found = await fetchPlaceIdentity('12345')
    expect(found).toMatchObject({ name: '12345', siruta: '12345', countyCode: null })
    expect(placeElections(found!).some(e => e.contest?.includes(':county:') || e.scope === 'county')).toBe(false)
  })

  it('rejects a partial referendum batch without caching a partial history', async () => {
    graphqlQuery.mockReset().mockImplementation(async (query: string) => {
      const keys = [...query.matchAll(/(\w+): electionResult\(/gu)].map(match => match[1])
      return Object.fromEntries(keys.filter(key => key !== 'r2007b').map(key => [key, null]))
    })
    await expect(fetchPlaceBallots(place, 'referendums')).rejects.toThrow('left out r2007b')
    expect(graphqlQuery).toHaveBeenCalledTimes(1)
  })

  it.each(['p2000a', 'mayor2012'])('can identify an older UAT from its exact scope in %s', async key => {
    const jurisdiction = { name: 'Localitatea Exemplu', countyCode: 'CJ', countyName: 'Cluj', sirutaCode: '12345', placeKey: 'uat:12345', placeType: 'uat' }
    graphqlQuery.mockReset().mockResolvedValueOnce({ electionContest: null }).mockResolvedValueOnce({ [key]: { place: jurisdiction } })
    expect(await fetchPlaceIdentity('12345')).toMatchObject({ name: jurisdiction.name, siruta: '12345', countyCode: 'CJ' })
    expect(graphqlQuery.mock.calls[1][1]).toMatchObject({ place: 'uat:12345' })
  })
})

it('confirms absence only after all historical scopes miss under the current identity deadline', async () => {
  graphqlQuery.mockReset().mockResolvedValueOnce({ electionContest: null }).mockImplementationOnce(async (query: string) =>
    Object.fromEntries([...query.matchAll(/(\w+): electionResult\(/gu)].map(match => [match[1], null])))
  expect(await readPlaceForSsr('9999999', new AbortController().signal)).toEqual({ identity: null })
  expect(graphqlQuery.mock.calls.map(call => call[2].operationName)).toEqual(['ElectionsPlaceIdentity', 'ElectionsHistoricalPlace'])
  expect(graphqlQuery.mock.calls[1][2].signal).toBe(graphqlQuery.mock.calls[0][2].signal)
})

it.each([new DOMException('Deadline passed', 'TimeoutError'), new Error('Offline')])('leaves a historical lookup error (%s) unresolved for retry', async error => {
  graphqlQuery.mockReset().mockResolvedValueOnce({ electionContest: null }).mockRejectedValueOnce(error)
  expect(await readPlaceForSsr('9999999', new AbortController().signal)).toEqual({})
  expect(graphqlQuery.mock.calls.map(call => call[2].operationName)).toEqual(['ElectionsPlaceIdentity', 'ElectionsHistoricalPlace'])
})

describe('the first places the server keeps', () => {
  const VOTES = { tallies: [{ measure: 'votes', allocationPhase: 'none', value: '60', status: 'VERIFIED', issues: [], share: { percent: '60' }, competitor: { kind: 'independent', label: 'ANA EXEMPLU' }, candidate: { label: 'ANA EXEMPLU' } }], turnout: [], participation: null, race: { tied: false }, contest: { status: 'held' } }
  /** The API with one mayor's ballot; counts the reads of ballots for each place. */
  function serveBallots(failing?: () => Promise<unknown>) {
    const asked: string[] = []
    graphqlQuery.mockReset().mockImplementation(async (query: string, variables: Record<string, unknown>) => {
      const siruta = /uat:(\d+)/u.exec(JSON.stringify(variables))?.[1] ?? ''
      if (query.includes('ElectionsPlaceIdentity')) return { electionContest: { jurisdiction: { placeKey: `uat:${siruta}`, sirutaCode: siruta, countyCode: 'CJ', countyName: 'Cluj', name: 'EXEMPLU', placeType: 'uat' } } }
      const { tallies: _tallies, ...turnout } = VOTES
      if (query.includes('tallies')) asked.push(siruta)
      if (query.includes('tallies') && failing) return failing()
      return Object.fromEntries([...query.matchAll(/(\w+): electionResult\(/gu)].map(([, key]) => [key, key === 'mayor2024' ? (query.includes('tallies') ? VOTES : turnout) : null]))
    })
    return asked
  }
  const read = (siruta: string) => readPlaceForSsr(siruta, new AbortController().signal)
  afterEach(() => void vi.useRealTimers())

  it('are bounded: the place asked for longest ago is read again', async () => {
    const asked = serveBallots()
    for (let i = 0; i <= 200; i++) expect((await read(String(30_000 + i))).leads).toHaveProperty('mayor2024')
    const reads = asked.length
    await read('30200')
    await read('30001')
    expect(asked).toHaveLength(reads)
    await read('30000')
    expect(asked.slice(reads)).toEqual(['30000', '30000', '30000'])
  })

  it('stand an hour at most', async () => {
    vi.useFakeTimers()
    serveBallots()
    expect((await read('31000')).leads).toHaveProperty('mayor2024')
    serveBallots(() => Promise.reject(new Error('offline')))
    await vi.advanceTimersByTimeAsync(59 * 60_000)
    expect((await read('31000')).leads).toHaveProperty('mayor2024')
    await vi.advanceTimersByTimeAsync(2 * 60_000)
    expect(await read('31000')).not.toHaveProperty('leads')
  })

  it('are waited for no longer than the page itself', async () => {
    vi.useFakeTimers()
    serveBallots(() => new Promise(() => undefined))
    const answer = graphqlQuery.getMockImplementation()!
    graphqlQuery.mockImplementation(async (query: string, ...rest: unknown[]) => {
      if (query.includes('ElectionsPlaceIdentity')) await new Promise((resolve) => setTimeout(resolve, 900))
      return answer(query, ...rest)
    })
    let page: unknown
    void read('34000').then((value) => void (page = value))
    await vi.advanceTimersByTimeAsync(1_000)
    expect(page).toHaveProperty('identity')
    expect(page).not.toHaveProperty('leads')
    // The reads end by their own limit: none holds a place in the next test.
    await vi.advanceTimersByTimeAsync(10_000)
  })

  it('come later for a place past the bound of the reads', async () => {
    vi.useFakeTimers()
    serveBallots(() => new Promise(() => undefined))
    const pages = Array.from({ length: 5 }, (_, i) => read(String(32_000 + i)))
    await vi.advanceTimersByTimeAsync(1_000)
    for (const page of await Promise.all(pages)) {
      expect(page).toHaveProperty('identity')
      expect(page).not.toHaveProperty('leads')
    }
    const ballots = graphqlQuery.mock.calls.filter(([query]) => String(query).includes('tallies'))
    expect(ballots.length).toBeLessThan(15)
    expect(ballots.length % 3).toBe(0)
    await vi.advanceTimersByTimeAsync(10_000)
    serveBallots()
    expect((await read('33000')).leads).toHaveProperty('mayor2024')
  })
})

