import { describe, expect, it } from 'vitest'
import { PROCEDURE_OPEN, PROCEDURE_UNPUBLISHED, VALUE_BANDS, bandCeiling, monthGrid, peakMonth, procedureShare, sellersOf, squarify } from './home-trends'

describe('procedureShare', () => {
  const year = { year: 2025, rows: [{ key: 'Licitatie deschisa', count: 80, share: 0.7223 }, { key: 'Licitatie deschisa accelerata', count: 1, share: 0.0076 }, { key: 'Negociere fara publicare prealabila ', count: 7, share: 0.0692 }] }

  it('is the served share of the one bucket, never a sum with its neighbours', () => {
    expect(procedureShare(year, PROCEDURE_OPEN)).toBe(0.7223)
    expect(procedureShare(year, PROCEDURE_UNPUBLISHED)).toBe(0.0692)
  })

  it('is unknown for a type the year has no bucket for', () => {
    expect(procedureShare(year, 'dialog competitiv')).toBeNull()
  })
})

describe('value bands', () => {
  it('stops a band a ban short of the next one, and leaves the last one open', () => {
    expect(bandCeiling(VALUE_BANDS[0]!)).toBe(999.99)
    expect(bandCeiling(VALUE_BANDS[VALUE_BANDS.length - 1]!)).toBeNull()
  })

  it('leaves no gap between a band and the next', () => {
    VALUE_BANDS.slice(1).forEach((band, index) => expect(band.min).toBe(VALUE_BANDS[index]?.max))
  })
})

describe('monthGrid', () => {
  const months = [
    ...Array.from({ length: 12 }, (_, index) => ({ month: `2025-${String(index + 1).padStart(2, '0')}`, value: index === 3 ? 500 : 100 + index, count: 10 })),
    { month: '2026-01', value: 90, count: 9 },
    { month: '2026-02', value: 900, count: 2 },
  ]
  const years = [
    { year: 2025, value: 1_666, count: 120 },
    { year: 2026, value: 90, count: 9 },
  ]

  it('draws the months past the cutoff as incomplete and keeps them off the scale', () => {
    const grid = monthGrid(months, '2026-01', years)
    expect(grid.years.map((row) => row.year)).toEqual([2025, 2026])
    expect(grid.years[1]?.cells[1]).toEqual({ month: '2026-02', value: 900, incomplete: true })
    expect(grid.years[1]?.cells[2]).toBeNull()
    expect(grid.max).toBe(500)
  })

  it("takes a complete year's total from the year series, and gives the year in progress none", () => {
    const grid = monthGrid(months, '2026-01', years)
    expect(grid.years[0]).toMatchObject({ total: 1_666, part: false })
    // Its months come from another read than the year series: a sum of one beside the cells of the other could disagree.
    expect(grid.years[1]).toMatchObject({ total: null, part: true })
    expect(monthGrid(months, '2026-01', []).years[0]?.total).toBeNull()
  })

  it('drops the years after the cutoff, and is empty without months', () => {
    expect(monthGrid(months, '2025-12', years).years.map((row) => row.year)).toEqual([2025])
    expect(monthGrid([], null, [])).toEqual({ years: [], max: 0 })
  })

  it("names a year's largest complete month", () => {
    const grid = monthGrid(months, '2026-01', years)
    expect(peakMonth(grid, 2025)?.month).toBe('2025-04')
    expect(peakMonth(grid, 2026)?.month).toBe('2026-01')
    expect(peakMonth(grid, 2030)).toBeNull()
  })
})

describe('sellersOf', () => {
  const bucket = (key: string | null, kind: 'top' | 'other' | 'unknown', share: number | null, displayKind: string | null = 'company') => ({ key, kind, displayKind, displayName: key, count: 1, money: 10, share })
  const read = {
    rankedBy: 'value' as const,
    buckets: [bucket('111', 'top', 0.0146), bucket('222', 'top', 0.0104), bucket('joint', 'top', 0.6351, 'joint'), bucket('withheld', 'top', 0.0241, 'withheld'), bucket(null, 'other', 0.2732, null), bucket(null, 'unknown', 0, null)],
  }

  it('keeps each group at the share the API served for its bucket', () => {
    const sellers = sellersOf(read, (each) => `name:${each.key}`)
    expect(sellers).toMatchObject({ joint: 0.6351, withheld: 0.0241, others: 0.2732 })
  })

  it('lists the firms apart from the reserved groups, which stay in the ranking', () => {
    const sellers = sellersOf(read, (each) => `name:${each.key}`)
    expect(sellers.firms.map((row) => row.key)).toEqual(['111', '222'])
    expect(sellers.ranking.rows.map((row) => row.key)).toEqual(['111', '222', 'joint', 'withheld'])
    expect(sellers.ranking.rows[0]?.label).toBe('name:111')
  })

  it('never makes a row of a 13-digit key, a person’s code', () => {
    const sellers = sellersOf({ rankedBy: 'value', buckets: [bucket('111', 'top', 0.5), bucket('1809901221140', 'top', 0.1, 'code_only')] }, (each) => `name:${each.key}`)
    expect(sellers.firms.map((row) => row.key)).toEqual(['111'])
    expect(JSON.stringify(sellers)).not.toContain('1809901221140')
  })

  it('has no figure for a group the API served no bucket for', () => {
    expect(sellersOf({ rankedBy: 'value', buckets: [bucket('111', 'top', 0.5)] }, () => 'x')).toMatchObject({ joint: null, withheld: null, others: null })
  })
})

describe('squarify', () => {
  it('fills the box, each tile as large as its value', () => {
    const rects = squarify([6, 3, 1], 1.6)
    const areas = rects.map((rect) => (rect ? rect.w * rect.h : 0))
    expect(areas.reduce((sum, area) => sum + area, 0)).toBeCloseTo(1)
    expect(areas[0]).toBeCloseTo(0.6)
    expect(areas[2]).toBeCloseTo(0.1)
    for (const rect of rects) {
      expect(rect!.x).toBeGreaterThanOrEqual(0)
      expect(rect!.x + rect!.w).toBeLessThanOrEqual(1 + 1e-9)
      expect(rect!.y + rect!.h).toBeLessThanOrEqual(1 + 1e-9)
    }
  })

  it('gives no tile to a value of zero, and none at all without a total', () => {
    expect(squarify([4, 0, 1], 1)[1]).toBeNull()
    expect(squarify([0, 0], 1)).toEqual([null, null])
  })
})

describe('sellersOf, a supplier the API does not name', () => {
  it('labels the row from the naming function alone, never from its key', () => {
    const read = { rankedBy: 'value' as const, buckets: [{ key: '14837428', kind: 'top' as const, displayKind: 'code_only', displayName: null, count: 1, money: 10, share: 0.01 }] }
    const sellers = sellersOf(read, () => 'Furnizor nenumit')
    expect(sellers.ranking.rows[0]?.label).toBe('Furnizor nenumit')
    expect(sellers.ranking.rows[0]?.displayKind).toBe('code_only')
  })

  it('drops a 13-digit key, a person’s code, rather than show it as a row (root, 1 December 2026)', () => {
    // A 13-digit key that fails the CNP check, as every such value in this public repo.
    const read = { rankedBy: 'value' as const, buckets: [{ key: '1809901221140', kind: 'top' as const, displayKind: 'code_only', displayName: null, count: 1, money: 10, share: 0.01 }] }
    expect(sellersOf(read, () => 'Furnizor nenumit').ranking.rows).toEqual([])
  })
})
