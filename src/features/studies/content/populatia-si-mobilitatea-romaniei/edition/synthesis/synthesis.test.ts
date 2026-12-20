import { describe, expect, it } from 'vitest'
import places from '../places.json'
import data from './data.json'

describe('National synthesis', () => {
  it('matches Play for every metropolitan centre and ring, including shared members', () => {
    const ids = new Set(data.metro.map((c) => c.id))
    expect(ids.size).toBe(100)
    expect(ids).toEqual(new Set(places.flatMap((p) => p.metro)))
    for (const c of data.metro) {
      const rows = places.filter((p) => p.metro.includes(c.id))
      const core = rows.find((p) => p.id === c.id)!
      expect([c.core, c.core + c.dc]).toEqual([core.d21, core.d26])
      expect([c.outer, c.outer + c.dr]).toEqual(
        ['d21', 'd26'].map((k) => rows.filter((p) => p !== core).reduce((s, p) => s + (k === 'd21' ? p.d21 : p.d26), 0)),
      )
      expect((100 * c.dc) / (c.core + c.outer)).toBeGreaterThan(-8)
      expect((100 * c.dc) / (c.core + c.outer)).toBeLessThan(3)
      expect((100 * c.dr) / (c.core + c.outer)).toBeGreaterThan(-5)
      expect((100 * c.dr) / (c.core + c.outer)).toBeLessThan(9)
    }
    const cases = data.metro.map(({ dc, dr }) => [dc, dr, dc + dr].map(Math.sign).join(','))
    expect(['-1,-1,-1', '-1,1,-1', '-1,1,1', '1,-1,1'].map((key) => cases.filter((c) => c === key).length)).toEqual([66, 24, 9, 1])
  })
  it('counts each commune once and reconciles census, classification and direction', () => {
    for (const [i, r] of data.rural.entries()) {
      const units = places.filter((p) => p.kind === 'comună' && Boolean(p.metro.length) === (i === 0))
      expect(r).toEqual({
        n: units.length,
        lost: units.filter((u) => u.p21 < u.p11).length,
        gain: units.filter((u) => u.p21 > u.p11).length,
        base: units.reduce((s, u) => s + u.p11, 0),
        change: units.reduce((s, u) => s + u.p21 - u.p11, 0),
      })
    }
    expect(places.filter((u) => u.p21 < u.p11)).toHaveLength(data.employment.decline)
    expect(data.census.map((c) => c.year)).toEqual([1966, 1977, 1992, 2002, 2011, 2021])
    for (const c of data.census) expect(c.urban + c.rural).toBe(c.total)
    expect(data.census[5].rural).toBe(data.rural.reduce((s, r) => s + r.base + r.change, 0))
  })
  it('checks both ends of the child series and the entire direction reversal', () => {
    const kids = (year: number) => data.kids.filter((r) => r.year === year).reduce((s, r) => s + r.n, 0)
    expect(kids(2026) - kids(2022)).toBe(-218609)
    expect(data.directions).toHaveLength(58)
    const toCities = (year: number) => data.directions.find((r) => r.year === year)!.inward
    expect(toCities(1990)).toBeGreaterThan(5 * toCities(1989))
    data.directions.forEach(({ year, inward, outward }, i) => {
      expect(year).toBe(1968 + i)
      expect(Math.sign(outward - inward)).toBe(year >= 1997 ? 1 : -1)
    })
  })
  it('keeps cohort sizes, exceptions and missing routes distinct', () => {
    expect(new Set(data.schools.map((c) => c.id)).size).toBe(50)
    expect(data.schools.every((c) => c.homes > 0 && c.children > 0 && c.students !== 0)).toBe(true)
    expect(data.schools.filter((c) => c.students < 0)).toHaveLength(7)
    expect(data.village).toMatchObject({ n: 560, reverse: 197 })
    expect(data.access).toMatchObject({ n: 441, close: 276, unknown: 12, missing: 7, hospital: 68, pair: 102, alone: 13 })
    expect(data.finance).toEqual({ groups: 323, above: 317, covered: 34 })
    expect(data.employment).toMatchObject({ both: 1245, fewer: 1124 })
  })
})
