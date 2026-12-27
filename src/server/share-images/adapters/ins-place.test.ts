import { beforeEach, describe, expect, it, vi } from 'vitest'
import { GraphQLRequestError } from '@/lib/graphql/graphql-client'
import { insPlaceCard, loadInsPlaceShare, type InsPlaceRead } from './ins-place'

const { graphqlQuery, placesReadable } = vi.hoisted(() => ({ graphqlQuery: vi.fn(), placesReadable: vi.fn(async () => true) }))
vi.mock('@/lib/graphql/graphql-client', async (original) => ({ ...(await original<object>()), graphqlQuery }))
vi.mock('../places-file', () => ({ placesReadable }))

const NOW = new Date('2026-12-24T12:00:00Z')
type Latest = InsPlaceRead['latest'][number]
const count = (code: string, value: string, year: string, status: string | null = null): Latest => ({ dataset: { code }, matchStrategy: 'TOTAL_FALLBACK', observation: { value, value_status: status, time_period: { iso_period: year } } })
const place = (name: string, code: string, county: readonly [string, string], ...latest: Latest[]): InsPlaceRead => ({
  identity: { nodes: [{ siruta_code: code, level: 'LAU', name_ro: name, parent_code: county[0], parent_name_ro: county[1] }] }, latest,
})
/** What INS published on 24 December 2026. */
const CLUJ = place('MUNICIPIUL CLUJ-NAPOCA', '54975', ['CJ', 'Cluj'], count('POP107D', '324860', '2026'), count('FOM104D', '195025', '2024'), count('LOC101B', '163582', '2025'))
const BUCHAREST = place('MUNICIPIUL BUCUREŞTI', '179132', ['B', 'București'], count('POP107D', '2108049', '2026'), count('FOM104D', '1053348', '2024'), count('LOC101B', '1080126', '2025'))
/** An invented place with invented figures. */
const EXAMPLE = place('EXEMPLU', '1', ['EX', 'Exemplu'], count('POP107D', '1105', '2026'), count('FOM104D', '119', '2024'), count('LOC101B', '1100', '2025'))
const cardOf = (read: InsPlaceRead, locale: 'ro' | 'en' = 'ro') => insPlaceCard({ read, locale, now: NOW })
const named = (name: string) => cardOf({ ...EXAMPLE, identity: { nodes: [{ ...EXAMPLE.identity.nodes[0]!, name_ro: name }] } })
const having = (changed: Latest) => cardOf({ ...EXAMPLE, latest: EXAMPLE.latest.map((latest) => (latest.dataset.code === changed.dataset.code ? changed : latest)) })

describe('insPlaceCard', () => {
  it('says who lives, who works and how many homes there are, each with its own time and as INS counts it', () => {
    expect(cardOf(CLUJ)).toEqual({
      who: 'Municipiu · județul Cluj', name: 'Cluj-Napoca', siruta: '54975',
      people: { figure: '324.860', unit: 'de locuitori', when: 'după domiciliu, la 1 ianuarie 2026', note: 'inclusiv cei plecați din țară' },
      others: [{ figure: '195.025', unit: 'de salariați lucrează aici', when: 'în medie, în 2024' }, { figure: '163.582', unit: 'de locuințe', when: 'la sfârșitul lui 2025' }],
    })
    expect(cardOf(CLUJ, 'en')).toEqual({
      who: 'Municipality · Cluj County', name: 'Cluj-Napoca', siruta: '54975',
      people: { figure: '324,860', unit: 'people', when: 'by permanent residence, 1 January 2026', note: 'including those who left the country' },
      others: [{ figure: '195,025', unit: 'employees work here', when: 'on average in 2024' }, { figure: '163,582', unit: 'homes', when: 'at the end of 2025' }],
    })
  })

  it('has no county for the capital, and its English name', () => {
    expect(cardOf(BUCHAREST)).toMatchObject({ who: 'Municipiu', name: 'București' })
    expect(cardOf(BUCHAREST, 'en')).toMatchObject({ who: 'Municipality', name: 'Bucharest' })
  })

  it('tells a commune from a town, and writes names as they are written', () => {
    expect(named('ORAŞ EXEMPLU')).toMatchObject({ who: 'Oraș · județul Exemplu', name: 'Exemplu' })
    expect(named('EXEMPLU')).toMatchObject({ who: 'Comună · județul Exemplu' })
    expect(['C.A.ROSETTI', 'C.A. ROSETTI', 'I. L. CARAGIALE', 'ALEXANDRU I.CUZA', 'ŞTEFAN CEL MARE', '1 DECEMBRIE', 'BĂIŢA DE SUB CODRU'].map((name) => named(name)?.name)).toEqual(
      ['C.A. Rosetti', 'C.A. Rosetti', 'I. L. Caragiale', 'Alexandru I. Cuza', 'Ștefan cel Mare', '1 Decembrie', 'Băița de sub Codru'])
  })

  it('puts „de" after the numbers that take it', () => {
    expect(cardOf(EXAMPLE)).toMatchObject({ people: { figure: '1.105', unit: 'locuitori' }, others: [{ figure: '119', unit: 'salariați lucrează aici' }, { figure: '1.100', unit: 'de locuințe' }] })
    expect(having(count('FOM104D', '120', '2024'))?.others[0].unit).toBe('de salariați lucrează aici')
  })

  it.each([
    ['is missing', { dataset: { code: 'LOC101B' }, matchStrategy: 'NO_DATA', observation: null }],
    ['is empty', { ...count('LOC101B', '', '2025'), observation: { value: null, value_status: ':', time_period: { iso_period: '2025' } } }],
    ['is marked by INS', count('FOM104D', '119', '2024', 'e')],
    ['is of more than one place', { ...count('FOM104D', '119', '2024'), matchStrategy: 'AMBIGUOUS_GEOGRAPHY' }],
    ['is nought', count('FOM104D', '0', '2024')],
    ['is no count', count('POP107D', '1105.5', '2026')],
    ['is of a month', count('POP107D', '1105', '2026-07')],
    ['is old', count('POP107D', '1105', '2019')],
  ] satisfies [string, Latest][])('has no card where one of the three %s', (_, changed) => {
    expect(having(changed)).toBeNull()
  })

  it('has no card for a set that did not come, for no place, or for one that is no locality', () => {
    expect(cardOf({ ...EXAMPLE, latest: EXAMPLE.latest.slice(1) })).toBeNull()
    expect(cardOf({ ...EXAMPLE, identity: { nodes: [] } })).toBeNull()
    expect(cardOf({ ...EXAMPLE, identity: { nodes: [{ ...EXAMPLE.identity.nodes[0]!, level: 'NUTS3' }] } })).toBeNull()
  })
})

describe('loadInsPlaceShare', () => {
  const load = () => loadInsPlaceShare({ params: { siruta: '54975' }, locale: 'ro', signal: new AbortController().signal })
  beforeEach(() => {
    vi.useFakeTimers({ now: NOW, toFake: ['Date'] })
    graphqlQuery.mockReset().mockResolvedValue(CLUJ)
    return () => vi.useRealTimers()
  })

  it('reads three sets of the place in one request', async () => {
    expect(await load()).toEqual({ card: cardOf(CLUJ), complete: true })
    expect(graphqlQuery).toHaveBeenCalledOnce()
    expect(graphqlQuery).toHaveBeenCalledWith(expect.stringMatching(/query InsPlaceShare[^]*insLatestDatasetValues\(entity: \{ sirutaCode: \$siruta, territoryLevel: LAU \}/u), { siruta: '54975', codes: ['POP107D', 'FOM104D', 'LOC101B'] }, { auth: 'none', signal: expect.any(AbortSignal) })
  })

  it('marks a card drawn without the shapes: it is not kept', async () => {
    placesReadable.mockResolvedValueOnce(false)
    expect(await load()).toMatchObject({ complete: false })
  })

  it('has no card for a code that INS does not know, and fails with a read that fails', async () => {
    graphqlQuery.mockRejectedValueOnce(new GraphQLRequestError('refused', { graphQLErrors: [{ message: 'refused', extensions: { code: 'INVALID_INPUT' } }] }))
    expect(await load()).toBeNull()
    graphqlQuery.mockRejectedValueOnce(new Error('down'))
    await expect(load()).rejects.toThrow('down')
  })
})
