import { gunzipSync } from 'node:zlib'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { describe, expect, it, vi } from 'vitest'
import { fetchPlaceBallots, fetchPlaceIdentity, fetchPlaceTurnouts, readPlaceForSsr } from './place-api'
import { placeElections, type PlaceIdentity } from '../lib/place'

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
