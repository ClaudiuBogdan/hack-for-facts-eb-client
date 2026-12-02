import { describe, expect, it, vi } from 'vitest'
import type { z } from 'zod'
import { placeTurnoutResponseSchema, type turnoutSchema } from '@/schemas/elections-results'
import fixture from './fixtures/turnout-1990-2025.json'
import { countsNotesOf, countyPlacesOf, dayDate, countyTurnoutOf, countyTurnoutResponseSchema, rateBins, rateSpan, ratedOf, servedRangesByKind, turnoutDaysOf, turnoutDaysResponseSchema } from './turnout'

vi.mock('@/lib/graphql/graphql-client', () => ({ graphqlQuery: vi.fn() }))
const { assertWholePlaces } = await import('../api/elections-analytics-api')

// The dev API on 29 November 2026, after the 50 elections landed: no national or locality rate served; county rates
// served for the European and presidential days, none for the local councils.
const DAYS = turnoutDaysResponseSchema.parse(fixture.days)
const byKey = Object.fromEntries(turnoutDaysOf(DAYS).map((day) => [day.key, day]))

describe('turnoutDaysOf', () => {
  it('reads every day in order, each with how many voted and who is on the lists', () => {
    const keys = turnoutDaysOf(DAYS).map((day) => day.key)
    // Every national ballot day 1990–2025 the API serves, in date order.
    expect(keys.slice(0, 3)).toEqual(['p1990', 'c1990', 'p1992a'])
    expect(keys.slice(-4)).toEqual(['p2024', 'c2024', 'p2025a', 'p2025b'])
    expect(keys).toHaveLength(34)
    const dates = keys.map(dayDate)
    expect([...dates].sort()).toEqual(dates)
    expect(byKey.p2025b).toMatchObject({ voted: 11641999, registered: 17996537 })
  })

  // Owner, 29 November 2026: a rate only where the API serves one; the client never divides two counts itself.
  it('makes no rate the API does not serve, even with both counts present', () => {
    expect(byKey.eu2024).toMatchObject({ voted: 9444894, registered: 18025329, rate: null })
    expect(byKey.p2025b?.rate).toBeNull()
    expect(byKey.c2024?.rate).toBeNull()
  })

  it('takes a served rate on any day, a parliamentary one too', () => {
    const served = turnoutDaysOf({ ...DAYS, c2024: DAYS.c2024 && { ...DAYS.c2024, participation: { percent: '48.48' } } })
    expect(served.find((day) => day.key === 'c2024')?.rate).toBeCloseTo(0.4848, 9)
  })

  it('says what each day’s counts take in, from the source’s codes and reach abroad', () => {
    expect(byKey.eu2024?.notes).toEqual(['domestic-roll'])
    expect(byKey.c2024?.notes).toEqual(['protocol-lists', 'postal'])
    expect(byKey.lc2024?.notes).toEqual(['protocol-lists'])
    expect(byKey.p2025b?.notes).toEqual(['postal'])
  })

  it('reads abroad as votes and their share of all votes, never a rate; the local elections have none', () => {
    expect(byKey.p2025b?.abroad).toBe(1645542)
    expect(byKey.p2025b?.abroadShare).toBeCloseTo(1645542 / 11641999, 9)
    expect(byKey.c2020?.abroad).toBe(266060)
    expect(byKey.lc2024).toMatchObject({ abroad: null, abroadShare: null })
    expect(Object.keys(byKey.p2025b ?? {})).not.toContain('abroadRate')
  })

  it('flags both counts a day shows', () => {
    expect(byKey.p2025b?.unchecked).toBe(true)
    expect(byKey.c2020?.issues).toEqual(expect.arrayContaining(['PROTOCOL_LIST_TOTAL', 'POSTAL_VOTED_ENVELOPES']))
  })

  it('flags an unverified abroad count apart from the national ones', () => {
    // European 2007: both national counts verified, the abroad count not yet.
    expect(byKey.eu2007).toMatchObject({ unchecked: false, abroadUnchecked: true })
  })

  it('leaves out a day the API does not serve', () => {
    expect(turnoutDaysOf({ ...DAYS, c2020: null, c2020Abroad: null }).map((day) => day.key)).not.toContain('c2020')
  })

  it('keeps a day with only its register count, who voted missing, never zero', () => {
    const eu = DAYS.eu2024 as z.infer<typeof turnoutSchema> | null
    const rollOnly = eu && { ...eu, turnout: eu.turnout.filter((row) => row.measure !== 'voted') }
    const day = turnoutDaysOf({ ...DAYS, eu2024: rollOnly }).find((item) => item.key === 'eu2024')
    expect(day).toMatchObject({ voted: null, registered: 18025329, rate: null, abroadShare: null })
  })
})

describe('countsNotesOf', () => {
  const row = (measure: string, issues: string[] = [], includesDiaspora: boolean | null = true) => ({ measure, value: '1', status: 'VERIFIED', issues, includesDiaspora })

  it('names supplementary voters, and no note where the counts say nothing', () => {
    expect(countsNotesOf([row('registered'), row('voted', ['TURNOUT_INCLUDES_SUPPLEMENTARY_VOTERS'])])).toEqual(['supplementary'])
    expect(countsNotesOf([row('registered'), row('voted')])).toEqual([])
  })

  it('reads a domestic roll only where the source says so on both counts, never from a missing reach', () => {
    expect(countsNotesOf([row('registered', [], null), row('voted')])).toEqual([])
    expect(countsNotesOf([row('registered', [], false), row('voted')])).toEqual(['domestic-roll'])
  })
})

describe('countyTurnoutOf', () => {
  const counties = countyTurnoutOf(countyTurnoutResponseSchema.parse(fixture.counties))

  it('reads each county’s served rate, and the counties with abroad add up to the national count', () => {
    expect(counties.days.p2025b!.rates).toHaveLength(42)
    expect(counties.days.eu2024!.rates.find((county) => county.code === 'AB')?.rate).toBeCloseTo(0.5593, 9)
    const voted = fixture.counties.p2025b.items.reduce((sum, item) => sum + Number(item.turnout.find((row) => row.measure === 'voted')?.value), 0)
    expect(voted + (byKey.p2025b?.abroad ?? 0)).toBe(byKey.p2025b?.voted)
  })

  it('keeps every county’s counts on a day with no county rate, with what they take in', () => {
    expect(counties.days.lc2024!.rates).toEqual([])
    expect(counties.days.lc2024!.counts).toHaveLength(42)
    expect(counties.days.lc2024!.counts.every((county) => county.voted !== null && county.registered !== null)).toBe(true)
    expect(counties.days.lc2024!.notes).toEqual(['protocol-lists'])
  })

  it('leaves a county without a served rate off the map, missing, never zero, and keeps its counts', () => {
    const raw = countyTurnoutResponseSchema.parse(fixture.counties)
    const eu = raw.eu2024!
    const withGap = { ...raw, eu2024: { ...eu, items: eu.items.map((item) => (item.place.countyCode === 'CJ' ? { ...item, participation: null } : item)) } }
    const gapped = countyTurnoutOf(withGap).days.eu2024!
    expect(gapped.rates.find((county) => county.code === 'CJ')).toBeUndefined()
    expect(gapped.counts.find((county) => county.code === 'CJ')?.voted).toBeGreaterThan(0)
  })
})

describe('the localities, one county at the Chamber', () => {
  const raw = placeTurnoutResponseSchema.parse(fixture.placesCJ)
  const places = countyPlacesOf([raw])
  /** Cluj's pages with a served rate on every locality: the rate path, which the API does not serve today. */
  const rated = countyPlacesOf([
    {
      c2020: { ...raw.c2020, items: raw.c2020.items.map((item, index) => ({ ...item, participation: { percent: String(40 + (index % 30)) } })) },
      c2024: { ...raw.c2024, items: raw.c2024.items.map((item, index) => ({ ...item, participation: { percent: String(45 + (index % 30)) } })) },
    },
  ])

  it('keeps every locality with its counts though no rate is served, with what they take in', () => {
    expect(places.c2024).toHaveLength(81)
    expect(places.c2020).toHaveLength(81)
    expect(places.c2024.find((place) => place.siruta === '54975')).toEqual({ siruta: '54975', name: 'Municipiul Cluj-Napoca', voted: 156743, registered: 281339, rate: null })
    expect(places.notes).toEqual(['protocol-lists'])
    expect(ratedOf(places.c2024)).toEqual([])
    expect(places.unchecked).toBe(true)
  })

  it('takes a served rate where there is one, and only those localities rank', () => {
    expect(ratedOf(rated.c2024)).toHaveLength(81)
    expect(rated.c2024[0]?.rate).toBeCloseTo(0.45, 9)
  })

  it('leaves out a locality with neither count', () => {
    const empty = { ...raw, c2024: { ...raw.c2024, items: raw.c2024.items.map((item) => (item.place.sirutaCode === '54975' ? { ...item, turnout: [] } : item)) } }
    expect(countyPlacesOf([empty]).c2024.find((place) => place.siruta === '54975')).toBeUndefined()
  })

  it('bins the served rates in 5-point steps over the span both years cover', () => {
    const [c2020, c2024] = [ratedOf(rated.c2020), ratedOf(rated.c2024)]
    const [lo, hi] = rateSpan(c2020, c2024)
    const bins = rateBins(c2024, lo, hi)
    expect(bins.reduce((sum, bin) => sum + bin.count, 0)).toBe(81)
    expect(bins[0]?.from).toBeCloseTo(lo, 9)
    // A rate on the span's upper edge falls in the last step, not past it.
    const edge = rateBins([{ siruta: '1', name: 'A', voted: 1, registered: 1, rate: hi }], lo, hi)
    expect(edge[edge.length - 1]?.count).toBe(1)
  })

  it('gives each type the served rates its localities carry, never one made from their counts', () => {
    // Cluj-Napoca's served rate here is 45%; its counts would make 55.7%, which must not appear.
    const { kinds: rows, unknown } = servedRangesByKind(ratedOf(rated.c2024), new Map([['54975', 'resedinta']]))
    expect(rows).toEqual([{ kind: 'resedinta', low: 0.45, high: 0.45, places: 1 }])
    expect(unknown).toBe(80)
  })

  it('spans a type from its lowest to its highest served rate', () => {
    const towns = [
      { siruta: '1', name: 'A', voted: 900, registered: 1000, rate: 0.9 },
      { siruta: '2', name: 'B', voted: 10, registered: 100, rate: 0.1 },
    ]
    expect(servedRangesByKind(towns, new Map([['1', 'oras'], ['2', 'oras']])).kinds).toEqual([{ kind: 'oras', low: 0.1, high: 0.9, places: 2 }])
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
