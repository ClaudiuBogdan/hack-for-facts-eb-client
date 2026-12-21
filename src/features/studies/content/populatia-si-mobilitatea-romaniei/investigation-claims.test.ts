import { describe, expect, it } from 'vitest'
import { formatStudyClaim } from '../../lib/study-format'
import { CLAIMS, SOURCES } from './index'

const rows = CLAIMS.filter((row) => row.id.startsWith('INV'))
function claim(id: string) {
  const row = rows.find((item) => item.id === id)
  if (!row) throw new Error('Missing measurement ' + id)
  return row
}

describe('Research expansion, F-01 to F-19', () => {
  it('requires provenance, units and original operands on all nine investigations', () => {
    const sources = new Set(SOURCES.map((s) => s.id))
    expect(new Set(rows.map((r) => r.id.split('.')[0])).size).toBe(9)
    for (const row of rows) {
      expect(row.id).toMatch(/^INV0[1-9]\.[a-z][a-zA-Z0-9]+$/)
      expect(row.sourceIds.length).toBeGreaterThan(0)
      for (const id of row.sourceIds) expect(sources.has(id), id).toBe(true)
      for (const field of [row.reference, row.measure, row.geography, row.limitations]) expect(field?.ro).toBeTruthy()
      if (row.unit === 'count') {
        expect(Number.isSafeInteger(row.value)).toBe(true)
        continue
      }
      expect(row.denominator).toBeGreaterThan(0)
      expect(Number.isFinite(row.numerator)).toBe(true)
      const ratio = Number(row.numerator) / Number(row.denominator)
      expect(row.value, row.id).toBeCloseTo(row.unit === 'percent' ? ratio * 100 : ratio, 2)
    }
  })

  it('retains the independent controls for the same 204 UATs and the one-month registration gap', () => {
    expect(claim('INV09.top204Employees')).toMatchObject({ numerator: 4_061_641, denominator: 5_094_288, value: 79.73 })
    expect(claim('INV09.top204Employees2024')).toMatchObject({ numerator: 4_345_305, denominator: 5_453_155, value: 79.68 })
    expect(claim('INV09.coreGapShare')).toMatchObject({ numerator: 9_916_093 - 7_779_780, denominator: 22_028_486 - 19_053_815 })
    expect(claim('INV09.communeGap')).toMatchObject({ numerator: 4_401_705 - 4_237_797, denominator: 4_237_797, value: 3.87 })
  })

  it('keeps coverage, comparators and populations distinct', () => {
    expect(formatStudyClaim(claim('INV01.hospitalRatio'), 'ro')).toBe('3,18')
    expect(claim('INV01.largerCatchment').numerator).toBe(120 - 11 - 1)
    expect(claim('INV02.populationDownJobsUp').denominator).toBe(1_526 + 895 + 13)
    expect(claim('INV03.incomeTax').numerator).toBe(199 - 30 - 25)
    expect(claim('INV03.moreEmployees').numerator).toBe(183)
    expect(claim('INV03.sameExtreme').denominator).toBe(617 + 669 - 2)
    expect(claim('INV04.outsideNetworks')).toMatchObject({ numerator: 621_593, denominator: 4_876_916, value: 12.75 })
    expect(claim('INV04.gasNoVolume')).toMatchObject({ numerator: 1 + 9 + 27, denominator: 4 + 14 + 36 })
    expect(claim('INV05.eitherReturn').value).toBe(516 + 280 - 64)
    const sources = claim('INV05.eitherReturn').sourceIds
    expect(sources.filter((id) => id.startsWith('RAIL.'))).toHaveLength(7)
    expect(sources.filter((id) => id.startsWith('BUS.'))).toHaveLength(30)
    expect(claim('INV06.withoutCapitalPair').numerator).toBe(claim('INV06.comparable').value + claim('INV06.unknownSaving').value)
    expect(claim('INV06.counterAcross')).toMatchObject({ numerator: 132, denominator: 3_181 - 651, value: 5.22 })
    expect(claim('INV06.counterResidentsShare')).toMatchObject({ numerator: 357_083, denominator: 7_409_071, value: 4.82 })
    expect(claim('INV06.noCounterResidents').limitations?.ro).not.toContain('alt județ')
    expect(claim('INV06.outsidePlacements')).toMatchObject({ numerator: 1_150 + 1_227, denominator: 11_194 + 16_243 })
    expect(claim('INV07.rediuGap')).toMatchObject({ numerator: 679 - 313, denominator: 313 })
    expect(claim('INV08.remoteGrowth')).toMatchObject({ numerator: 8 + 13, denominator: 17 + 121 })
  })
})
