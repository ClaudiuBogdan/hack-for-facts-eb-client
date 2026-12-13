import { describe, expect, it } from 'vitest'
import { chamberCountiesResponseSchema, chamberPlacesResponseSchema, presidentCountiesResponseSchema, scopeCountiesResponseSchema } from '@/schemas/elections-results'
import { ballotOccurrence } from './map-ballots'
import { hartaNotes } from './harta-notes'
import { ELECTIONS_MAP_BALLOTS } from '@/schemas/elections-search'
import {

  MAP_KINDS,
  ballotsOfKind,
  candidateOf,
  chamberCountiesOf,
  chamberPlacesOf,
  countyChangesOf,
  divergingSteps,
  equalSteps,
  isNoChange,
  mapBallotChip,
  mapBallotLabel,
  mapKindOf,
  mapLinesOf,
  placeShare,
  presidentMapOf,
  presidentShare,
  scopeCountiesOf,
  shadeOf,
} from './party-map'

describe('presidentMapOf', () => {
  const vote = (kind: string, actorKey: string | null, label: string, value: number, status = 'VERIFIED') => ({ measure: 'votes', allocationPhase: 'none', value: String(value), status, competitor: { kind, actorKey, label } })
  const A = (value: number) => vote('independent', null, 'A', value)
  const B = (value: number) => vote('independent', null, 'B', value)
  const PSD = (value: number, status = 'VERIFIED') => vote('party', 'partidul-social-democrat', 'PARTIDUL SOCIAL DEMOCRAT', value, status)
  const raw = presidentCountiesResponseSchema.parse({
    counties: {
      total: 2,
      hasMore: false,
      items: [
        { place: { countyCode: 'CJ' }, tallies: [A(10), B(40), PSD(50)] },
        { place: { countyCode: 'AB' }, tallies: [A(20), PSD(30, 'SUSPECT')] },
      ],
    },
    // The counties alone put PSD first; nationally B, then A, lead: the national result (votes abroad too) decides.
    n: { tallies: [A(100), B(120), PSD(90)] },
  })
  const map = presidentMapOf('p2025a', raw)

  it('keeps every candidate apart, two independents included, in the national order', () => {
    expect(map.candidates.map((candidate) => candidate.label)).toEqual(['B', 'A', 'PSD'])
    expect(map.candidates.map((candidate) => candidate.line)).toEqual(['ind', 'ind', 'psd'])
  })

  it('uses the county’s qualified percentage, including a printed zero', () => {
    const countyMap = presidentMapOf('p2025a', presidentCountiesResponseSchema.parse({
      n: { tallies: [A(80), B(10)] },
      counties: { total: 1, hasMore: false, items: [{ place: { countyCode: 'CJ' }, tallies: [
        { ...A(2), share: { percent: '9.52', denominator: '21' } }, { ...B(0), share: { percent: '0.00', denominator: '21' } },
      ] }] },
    }))
    expect(presidentShare(countyMap.counties[0]!, 0)).toBeCloseTo(0.0952, 8)
    expect(presidentShare(countyMap.counties[0]!, 1)).toBe(0)
  })

  it('aligns each county’s votes to the candidates, a candidate with no row there missing, never zero', () => {
    const alba = map.counties.find((county) => county.code === 'AB')
    expect(alba?.votes).toEqual([null, 20, 30])
    expect(alba?.whole).toBe(50)
    expect(alba?.verified).toBe(false)
    expect(presidentShare(alba!, 0)).toBeNull()
    expect(presidentShare(alba!, 2)).toBeCloseTo(0.6)
  })

  it('keeps a candidate the national result names although no county row does, and marks a known defect per row', () => {
    const partial = presidentMapOf(
      'p2025a',
      presidentCountiesResponseSchema.parse({ counties: { total: 1, hasMore: false, items: [{ place: { countyCode: 'CJ' }, tallies: [B(40)] }] }, n: { tallies: [A(100), B(90)] } }),
    )
    expect(partial.candidates.map((candidate) => candidate.label)).toEqual(['A', 'B'])
    expect(partial.counties[0]?.votes).toEqual([null, 40])
    expect(map.counties.find((county) => county.code === 'AB')?.suspect).toEqual([false, false, true])
  })

  it('orders by the counties when the national result is not served', () => {
    const local = presidentMapOf('p2025a', { ...raw, n: null })
    expect(hartaNotes({ maps: [], president: local }).alerts.join(' ')).toContain('suma voturilor din județele disponibile')
    expect(local.candidates.map((candidate) => candidate.label)).toEqual(['PSD', 'B', 'A'])
  })

  it('picks the address’s place, or the most voted when the round has no such place', () => {
    expect(candidateOf(map, undefined)).toEqual({ index: 0, swapped: false })
    expect(candidateOf(map, 2)).toEqual({ index: 1, swapped: false })
    expect(candidateOf(map, 7)).toEqual({ index: 0, swapped: true })
  })
})

describe('the Putere map’s elections, by kind', () => {
  it('splits every election into one kind, newest first', () => {
    expect(MAP_KINDS).toEqual(['c', 's', 'eu', 'cj', 'lc', 'm', 'p', 'r'])
    expect(ballotsOfKind('cj')).toEqual(['cj2024', 'cj2020', 'cj2016', 'cj2012', 'cj2004'])
    expect(ballotsOfKind('p')[0]).toBe('p2025b')
    expect(mapKindOf('p2000b')).toBe('p')
    expect(MAP_KINDS.flatMap((kind) => ballotsOfKind(kind)).sort()).toEqual([...ELECTIONS_MAP_BALLOTS].sort())
    for (const ballot of ELECTIONS_MAP_BALLOTS) expect(ballotOccurrence(ballot)).toMatch(/^ro:[a-z]+:\d{4}(?::\d{4}-\d{2}-\d{2})?:\d{4}-\d{2}-\d{2}$/u)
  })

  it('names each election and its chip, the annulled round marked', () => {
    expect(mapBallotLabel('cj2016')).toBe('Consilii județene 2016')
    expect(mapBallotLabel('p2025b')).toBe('Președinte 2025, turul 2')
    expect(mapBallotLabel('p2024a')).toBe('Președinte 2024, turul 1 (anulat)')
    expect(mapBallotChip('cj2004')).toBe('2004')
    expect(mapBallotChip('p2025b')).toBe('2025 · t2')
    expect(mapBallotChip('p2024a')).toBe('2024 · t1 · tur anulat')
  })
})

const row = (kind: string, actorKey: string | null, label: string, value: number, status = 'VERIFIED') => ({
  measure: 'votes',
  allocationPhase: 'none',
  value: String(value),
  status,
  competitor: { kind, actorKey, label },
})
const PSD = (value: number) => row('party', 'partidul-social-democrat', 'PARTIDUL SOCIAL DEMOCRAT', value)
const PNL = (value: number) => row('party', 'partidul-national-liberal', 'PARTIDUL NAȚIONAL LIBERAL', value)
const USR_PLUS = (value: number) => row('list', null, 'ALIANȚA USR PLUS', value)
const PERSON = (value: number) => row('independent', 'a-person', 'A PERSON’S NAME', value)

describe('chamberCountiesOf', () => {
  const raw = chamberCountiesResponseSchema.parse({
    c_CJ: { tallies: [PSD(20), PNL(30), PERSON(50)] },
    c_B: { tallies: [PSD(10), USR_PLUS(30), row('party', 'partidul-social-democrat', 'PSD', 5, 'SUSPECT')] },
    c_AB: null,
  })
  const map = chamberCountiesOf('c2020', raw)

  it('reads each county contest by its alias, leaves a county the read does not serve out, and folds lists by hand', () => {
    expect(map.counties.map((county) => county.code)).toEqual(['CJ', 'B'])
    const bucharest = map.counties.find((county) => county.code === 'B')
    expect(bucharest?.votes.find((item) => item.line === 'usr')?.value).toBe(30)
    expect(bucharest?.votes.find((item) => item.line === 'psd')).toMatchObject({ value: 15, suspect: true })
    expect(bucharest?.verified).toBe(false)
  })

  it('keeps no independent’s name or key past the fold', () => {
    expect(JSON.stringify(map)).not.toMatch(/A PERSON|a-person/u)
  })

  it('takes a share from the place’s vote rows, and none where the line did not run', () => {
    const cluj = map.counties.find((county) => county.code === 'CJ')
    expect(cluj && placeShare(cluj, 'psd')).toBeCloseTo(0.2, 9)
    expect(cluj && placeShare(cluj, 'usr')).toBeNull()
  })

  it('keeps printed zero on the map and uses the national order when diaspora reverses it', () => {
    const result = chamberCountiesOf('c2024', chamberCountiesResponseSchema.parse({
      c_CJ: { tallies: [PSD(0), PNL(60), USR_PLUS(45)] },
      n: { tallies: [PSD(90), PNL(80)] },
    }))
    expect(mapLinesOf(result)).toEqual(['psd', 'pnl', 'usr'])
    expect(placeShare(result.counties[0]!, 'psd')).toBe(0)
    expect(placeShare(result.counties[0]!, 'aur')).toBeNull()
    expect(hartaNotes({ maps: [result] }).alerts.join(' ')).toContain('suma voturilor din județele disponibile')
  })

  it('orders the party picker by votes across the counties, named lines only', () => {
    expect(mapLinesOf(map)).toEqual(['psd', 'pnl', 'usr'])
  })
})

describe('scopeCountiesOf and chamberPlacesOf', () => {
  it('reads an election’s county scopes and a county’s localities by code', () => {
    const counties = scopeCountiesOf('eu2024', scopeCountiesResponseSchema.parse({ counties: { total: 2, hasMore: false, items: [{ place: { countyCode: 'CJ' }, tallies: [PSD(1)] }, { place: { countyCode: null }, tallies: [PSD(2)] }] } }))
    expect(counties.counties.map((county) => county.code)).toEqual(['CJ'])
    const places = chamberPlacesOf([chamberPlacesResponseSchema.parse({ places: { total: 1, hasMore: false, items: [{ place: { sirutaCode: '54975', name: 'CLUJ-NAPOCA' }, tallies: [PSD(15), PNL(35)] }] } })])
    expect(places).toEqual([{ code: '54975', name: 'Cluj-Napoca', votes: expect.any(Array), whole: 50, verified: true }])
  })
})

describe('the map’s steps', () => {
  it('cuts five equal shades between the lowest and highest value, the highest in the darkest', () => {
    const edges = equalSteps([0.1, 0.2, 0.6])
    expect(edges).toEqual([0.2, 0.30000000000000004, 0.4, 0.5])
    expect(shadeOf(0.1, edges)).toBe(0)
    expect(shadeOf(0.6, edges)).toBe(4)
  })

  it('spans a change evenly either side of zero, out to the largest change', () => {
    const edges = divergingSteps([-0.06, 0.03])
    expect(edges).toEqual([-0.04, -0.02, 0, 0.02, 0.04])
    expect(shadeOf(-0.06, edges)).toBe(0)
    expect(shadeOf(-0.01, edges)).toBe(2)
    expect(shadeOf(0.03, edges)).toBe(4)
  })
})

describe('countyChangesOf', () => {
  const before = chamberCountiesOf('c2020', chamberCountiesResponseSchema.parse({ c_CJ: { tallies: [PSD(30), PNL(70)] }, c_AB: { tallies: [PSD(40), PNL(60)] } }))
  const after = chamberCountiesOf('c2024', chamberCountiesResponseSchema.parse({ c_CJ: { tallies: [PSD(20), PNL(60), row('party', 'partidul-s-o-s-romania', 'SOS', 20)] }, c_SV: { tallies: [PSD(50)] } }))

  it('uses reported votes for both years of a county change if only one year has a published share', () => {
    const mixed = chamberCountiesOf('c2024', chamberCountiesResponseSchema.parse({
      c_CJ: { tallies: [{ ...PSD(30), share: { percent: '15.00', denominator: '200' } }, PNL(70)] },
    }))
    expect(countyChangesOf(before, mixed, 'psd')[0]).toMatchObject({ before: 0.3, after: 0.3, delta: 0, basis: 'reported' })
  })

  it('lists every county either year serves, a change only where both years have a share', () => {
    const changes = countyChangesOf(before, after, 'psd')
    expect(changes.map((change) => change.code)).toEqual(['CJ', 'SV', 'AB'])
    expect(changes.find((change) => change.code === 'CJ')?.delta).toBeCloseTo(-0.1, 9)
    // Suceava only in 2024, Alba only in 2020: missing a year, never a change.
    expect(changes.find((change) => change.code === 'SV')).toMatchObject({ served: { before: false, after: true }, delta: null })
    expect(changes.find((change) => change.code === 'AB')).toMatchObject({ served: { before: true, after: false }, delta: null })
  })

  it('gives a line that ran one year only no change, never a change from zero, and keeps a county where it never ran', () => {
    const sos = countyChangesOf(before, after, 'sos')
    expect(sos.find((change) => change.code === 'CJ')).toEqual({ code: 'CJ', served: { before: true, after: true }, before: null, after: 0.2, delta: null, basis: 'reported', suspect: false, suspectBefore: false, suspectAfter: false })
    expect(sos.find((change) => change.code === 'SV')).toMatchObject({ before: null, after: null, delta: null })
  })

  it('calls a change that shows as 0.0 points no change', () => {
    expect(isNoChange(0.00035)).toBe(true)
    expect(isNoChange(-0.0004)).toBe(true)
    expect(isNoChange(0.0006)).toBe(false)
  })
})

it.each([{ items: [] }, { items: [{ place: { countyCode: 'CJ' }, tallies: [] }] }])('identifies absent county vote breakdowns (%j)', ({ items }) => {
  const raw = scopeCountiesResponseSchema.parse({ counties: { total: items.length, hasMore: false, items } })
  expect(scopeCountiesOf('m2020', raw)).toMatchObject({ noBreakdown: true })
})
