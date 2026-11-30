import { describe, expect, it } from 'vitest'
import { chamberCountiesResponseSchema, chamberPlacesResponseSchema, scopeCountiesResponseSchema } from '@/schemas/elections-results'
import { chamberCountiesOf, chamberPlacesOf, countyChangesOf, divergingSteps, equalSteps, isNoChange, mapLinesOf, placeShare, scopeCountiesOf, shadeOf } from './party-map'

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

  it('orders the party picker by votes across the counties, named lines only', () => {
    expect(mapLinesOf(map)).toEqual(['psd', 'pnl', 'usr'])
  })
})

describe('scopeCountiesOf and chamberPlacesOf', () => {
  it('reads an election’s county scopes and a county’s localities by code', () => {
    const counties = scopeCountiesOf('eu2024', scopeCountiesResponseSchema.parse({ counties: { total: 2, hasMore: false, items: [{ place: { countyCode: 'CJ' }, tallies: [PSD(1)] }, { place: { countyCode: null }, tallies: [PSD(2)] }] } }))
    expect(counties.counties.map((county) => county.code)).toEqual(['CJ'])
    const places = chamberPlacesOf([chamberPlacesResponseSchema.parse({ places: { total: 1, hasMore: false, items: [{ place: { sirutaCode: '54975', name: 'CLUJ-NAPOCA' }, tallies: [PSD(15), PNL(35)] }] } })])
    expect(places).toEqual([{ code: '54975', name: 'CLUJ-NAPOCA', votes: expect.any(Array), whole: 50, verified: true }])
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
    expect(sos.find((change) => change.code === 'CJ')).toEqual({ code: 'CJ', served: { before: true, after: true }, before: null, after: 0.2, delta: null, suspect: false, suspectBefore: false, suspectAfter: false })
    expect(sos.find((change) => change.code === 'SV')).toMatchObject({ before: null, after: null, delta: null })
  })

  it('calls a change that shows as 0.0 points no change', () => {
    expect(isNoChange(0.00035)).toBe(true)
    expect(isNoChange(-0.0004)).toBe(true)
    expect(isNoChange(0.0006)).toBe(false)
  })
})
