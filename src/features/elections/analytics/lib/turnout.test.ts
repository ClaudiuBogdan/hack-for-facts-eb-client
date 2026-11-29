import { describe, expect, it, vi } from 'vitest'
import { countyTurnoutResponseSchema, placeTurnoutResponseSchema, turnoutDaysResponseSchema } from '@/schemas/elections-results'
import fixture from './fixtures/turnout-2020-2025.json'
import { countyPlacesOf, countyTurnoutOf, rateBins, rateSpan, ratesByKind, turnoutDaysOf } from './turnout'

vi.mock('@/lib/graphql/graphql-client', () => ({ graphqlQuery: vi.fn() }))
const { assertWholePlaces } = await import('../api/elections-analytics-api')

const DAYS = turnoutDaysResponseSchema.parse(fixture.days)
const byKey = Object.fromEntries(turnoutDaysOf(DAYS).map((day) => [day.key, day]))

describe('turnoutDaysOf', () => {
  it('reads every day in order, each with how many voted', () => {
    expect(turnoutDaysOf(DAYS).map((day) => day.key)).toEqual(['c2020', 'eu2024', 'lc2024', 'p2024', 'c2024', 'p2025a', 'p2025b'])
    expect(byKey.p2025b?.voted).toBe(11641999)
  })

  it('takes the served rate where the API serves it (European, local)', () => {
    expect(byKey.eu2024).toMatchObject({ rate: 0.524, rateKind: 'served' })
    expect(byKey.lc2024).toMatchObject({ rate: 0.4962, rateKind: 'served' })
  })

  it('derives the presidential rate on its own base, marked derived', () => {
    expect(byKey.p2025b?.rateKind).toBe('derived')
    expect(byKey.p2025b?.rate).toBeCloseTo(11641999 / 17996537, 9)
  })

  // Owner, 29 November 2026: the Chamber's registered is a wider base (Cluj 652,377 against 615,924 a week earlier).
  it('gives the parliamentary days no rate, only how many voted', () => {
    expect(byKey.c2024).toMatchObject({ voted: 9454678, rate: null, rateKind: null })
    expect(byKey.c2020).toMatchObject({ voted: 6059113, rate: null, rateKind: null })
  })

  it('keeps a parliamentary day count-only even if the API serves a rate one day', () => {
    const served = turnoutDaysOf({ ...DAYS, c2024: DAYS.c2024 && { ...DAYS.c2024, participation: { percent: '48.48' } } })
    expect(served.find((day) => day.key === 'c2024')).toMatchObject({ rate: null, rateKind: null })
  })

  it('flags only the counts a day’s figures use: a parliamentary registered is not shown, so its flags are not raised', () => {
    expect(byKey.c2020?.issues).not.toContain('OFFICIAL_TOTAL_DIFFERS')
  })

  it('reads abroad as votes and their share of all votes, never a rate; the local elections have none', () => {
    expect(byKey.p2025b?.abroad).toBe(1645542)
    expect(byKey.p2025b?.abroadShare).toBeCloseTo(1645542 / 11641999, 9)
    expect(byKey.c2020?.abroad).toBe(266060)
    expect(byKey.lc2024).toMatchObject({ abroad: null, abroadShare: null })
    expect(Object.keys(byKey.p2025b ?? {})).not.toContain('abroadRate')
  })

  it('keeps the flags the counts carry', () => {
    expect(byKey.c2020?.unchecked).toBe(true)
    expect(byKey.c2020?.issues).toEqual(expect.arrayContaining(['POSTAL_VOTED_ENVELOPES']))
  })

  it('leaves out a day the API does not serve', () => {
    expect(turnoutDaysOf({ ...DAYS, c2020: null, c2020Abroad: null }).map((day) => day.key)).not.toContain('c2020')
  })
})

describe('countyTurnoutOf', () => {
  it('reads each county’s served rate on the five days, and the counties with abroad add up to the national count', () => {
    const counties = countyTurnoutOf(countyTurnoutResponseSchema.parse(fixture.counties))
    expect(counties.p2025b).toHaveLength(42)
    expect(counties.p2025b.find((county) => county.code === 'CJ')?.rate).toBeCloseTo(0.6961, 9)
    const voted = fixture.counties.p2025b.items.reduce((sum, item) => sum + Number(item.turnout.find((row) => row.measure === 'voted')?.value), 0)
    expect(voted + (byKey.p2025b?.abroad ?? 0)).toBe(byKey.p2025b?.voted)
  })

  it('leaves out a county without a served rate: missing, never zero', () => {
    const raw = countyTurnoutResponseSchema.parse(fixture.counties)
    const withGap = { ...raw, eu2024: { ...raw.eu2024, items: raw.eu2024.items.map((item) => (item.place.countyCode === 'CJ' ? { ...item, participation: null } : item)) } }
    expect(countyTurnoutOf(withGap).eu2024.find((county) => county.code === 'CJ')).toBeUndefined()
  })
})

describe('the localities, one county at the Chamber', () => {
  const places = countyPlacesOf([placeTurnoutResponseSchema.parse(fixture.placesCJ)])

  it('reads every locality, with the rate served on the Chamber’s own base', () => {
    expect(places.c2024).toHaveLength(81)
    expect(places.c2024.find((place) => place.siruta === '54975')).toMatchObject({ name: 'MUNICIPIUL CLUJ-NAPOCA', rate: 0.5571 })
  })

  it('bins the rates in 5-point steps over the span both years cover', () => {
    const [lo, hi] = rateSpan(places.c2020, places.c2024)
    const bins = rateBins(places.c2024, lo, hi)
    expect(bins.reduce((sum, bin) => sum + bin.count, 0)).toBe(81)
    expect(bins[0]?.from).toBeCloseTo(lo, 9)
    // A rate on the span's upper edge falls in the last step, not past it.
    const edge = rateBins([{ siruta: '1', name: 'A', voted: 1, registered: 1, rate: hi }], lo, hi)
    expect(edge[edge.length - 1]?.count).toBe(1)
  })

  it('sums the votes over the registered by type of place, and counts a place without a type apart', () => {
    const kinds = new Map([['54975', 'resedinta']])
    const { kinds: rows, unknown } = ratesByKind(places.c2024, kinds)
    expect(rows).toEqual([{ kind: 'resedinta', rate: 156743 / 281339, places: 1 }])
    expect(unknown).toBe(80)
  })

  it('weighs each type by its rolls, not by a mean of its places’ rates', () => {
    const towns = [
      { siruta: '1', name: 'A', voted: 900, registered: 1000, rate: 0.9 },
      { siruta: '2', name: 'B', voted: 10, registered: 100, rate: 0.1 },
    ]
    expect(ratesByKind(towns, new Map([['1', 'oras'], ['2', 'oras']])).kinds).toEqual([{ kind: 'oras', rate: 910 / 1100, places: 2 }])
  })

  it('leaves out a locality without a served rate: the client never makes one', () => {
    const raw = placeTurnoutResponseSchema.parse(fixture.placesCJ)
    const gap = { ...raw, c2024: { ...raw.c2024, items: raw.c2024.items.map((item) => (item.place.sirutaCode === '54975' ? { ...item, participation: null } : item)) } }
    expect(countyPlacesOf([gap]).c2024.find((place) => place.siruta === '54975')).toBeUndefined()
    expect(places.unchecked).toBe(true)
  })
})

describe('assertWholePlaces', () => {
  const raw = placeTurnoutResponseSchema.parse(fixture.placesCJ)
  it('accepts whole lists, and fails a repeated locality even when the count adds up', () => {
    expect(() => assertWholePlaces([raw], 'CJ')).not.toThrow()
    const first = raw.c2024.items[0]
    const repeated = { ...raw, c2024: { ...raw.c2024, items: [...raw.c2024.items.slice(0, -1), ...(first ? [first] : [])] } }
    expect(() => assertWholePlaces([repeated], 'CJ')).toThrow(/changed while they were read/u)
  })

  it('accepts a year that finished a page early, its later page empty', () => {
    const empty = { ...raw, c2020: { ...raw.c2020, items: [] }, c2024: { ...raw.c2024, items: [] } }
    expect(() => assertWholePlaces([raw, empty], 'CJ')).not.toThrow()
  })
})
