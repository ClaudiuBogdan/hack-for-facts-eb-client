import { describe, expect, it } from 'vitest'
import { countyCouncilResponseSchema, localMandatesResponseSchema } from '@/schemas/elections-results'
import fixture from './fixtures/local-2024-mandates.json'
import { total } from './lines'
import { countyCouncilOf, localMandatesOf } from './mandates'

/** Cut from the dev API's response on 2026-11-28: the national rows and AB, B, CJ, CV (independent labels replaced). */
const mandates = localMandatesOf(localMandatesResponseSchema.parse(fixture.mandates))

describe('localMandatesOf', () => {
  it('includes councillor-only counties', () => {
    const raw = localMandatesResponseSchema.parse(fixture.mandates)
    const result = localMandatesOf({ ...raw, mayorCounties: { total: 0, hasMore: false, items: [] } })
    expect(result.counties.find((county) => county.code === 'CJ')).toMatchObject({ mayors: null, councillors: expect.any(Array) })
  })

  it.each(['mayorCounties', 'councilCounties'] as const)('rejects unfinished and repeated %s before folding', (key) => {
    const raw = localMandatesResponseSchema.parse(fixture.mandates)
    expect(() => localMandatesOf({ ...raw, [key]: { ...raw[key], hasMore: true } })).toThrow()
    const first = raw[key].items[0]!
    expect(() => localMandatesOf({ ...raw, [key]: { total: 2, hasMore: false, items: [first, first] } })).toThrow()
  })

  it('preserves a national report omission while retaining the sector-derived seat count', () => {
    const raw = localMandatesResponseSchema.parse(fixture.mandates)
    const original = raw.council?.tallies[0]
    if (!original) throw new Error('Expected a national council fixture tally')
    const added = { ...original, measure: 'mandates' as const, allocationPhase: 'final' as const, value: '3', status: 'VERIFIED' as const, issues: ['NATIONAL_REPORT_OMITS_COMPETITOR'] }
    const projected = localMandatesOf({ ...raw, council: { tallies: [added] } })
    expect(projected.nationalCouncilReportOmission).toBe(true)
    expect(total(projected.councillors ?? [])).toBe(3)
  })

  it('reads the national mandates by line, with the counties the totals leave out', () => {
    expect(total(mandates.mayors)).toBe(3178)
    expect(total(mandates.councillors)).toBe(39692)
    expect(mandates.mayors?.[0]).toMatchObject({ line: 'psd', value: 1674 })
    expect(mandates.missing).toEqual(['B'])
    expect(mandates.mayorMissing).toEqual(['B'])
    expect(mandates.suspect).toBe(true)
  })

  it('keeps the mayor tallies’ own missing counties apart from the council’s', () => {
    const raw = localMandatesResponseSchema.parse(fixture.mandates)
    const clean = (tallies: NonNullable<typeof raw.mayor>['tallies']) => tallies.map((row) => ({ ...row, issues: row.issues.filter((issue) => !issue.startsWith('MISSING_SCOPE:county:')) }))
    const mayor = { tallies: clean(raw.mayor?.tallies ?? []) }
    const council = { tallies: clean(raw.council?.tallies ?? []).map((row, i) => (i === 0 ? { ...row, issues: [...row.issues, 'MISSING_SCOPE:county:CJ'] } : row)) }
    const result = localMandatesOf({ ...raw, mayor, council })
    // Only the council tallies miss a county: the alert still names it, the mayor comparison drops nothing.
    expect(result.missing).toEqual(['CJ'])
    expect(result.mayorMissing).toEqual([])
  })

  it('keeps the county council’s two allocation phases apart', () => {
    expect(total(mandates.countyCouncil.first)).toBe(1261)
    expect(total(mandates.countyCouncil.second)).toBe(77)
  })

  it('reads each county, and a county whose item has no mandates as missing, not zero', () => {
    expect(mandates.counties.map((county) => county.code)).toEqual(['AB', 'B', 'CJ', 'CV'])
    const cv = mandates.counties.find((county) => county.code === 'CV')
    expect(cv?.mayors?.[0]).toMatchObject({ line: 'udmr', value: 34 })
    const b = mandates.counties.find((county) => county.code === 'B')
    expect(b).toEqual({ code: 'B', mayors: null, councillors: null })
  })

  it('keeps nothing of an independent but its line', () => {
    expect(JSON.stringify(mandates)).not.toMatch(/INDEPENDENT|label|actorKey/u)
  })

  it('reads a response without aggregates as missing everywhere', () => {
    const empty = localMandatesOf({ mayor: null, council: null, county: null, mayorCounties: { total: 0, hasMore: false, items: [] }, councilCounties: { total: 0, hasMore: false, items: [] } })
    expect(empty).toEqual({ mayors: null, councillors: null, countyCouncil: { first: null, second: null }, counties: [], missing: [], mayorMissing: [], suspect: false })
  })
})

describe('countyCouncilOf', () => {
  it('reads one county’s council by phase', () => {
    const council = countyCouncilOf(countyCouncilResponseSchema.parse(fixture.countyCouncilCJ))
    expect(total(council.first)).toBe(33)
    expect(total(council.second)).toBe(3)
    expect(countyCouncilOf({ electionResult: null })).toEqual({ first: null, second: null })
  })
})
