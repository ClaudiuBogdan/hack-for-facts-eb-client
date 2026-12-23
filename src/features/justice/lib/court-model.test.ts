import { describe, expect, it } from 'vitest'
import { FIXTURE_COURT, FIXTURE_YEAR, courtSheetFixture } from '../fixtures/judicial-fixtures'
import { childLevelOf, courtLastYear, courtYearBars, courtYearChoices } from './court-model'
import { JUSTICE_LAST_CAPTURE_YEAR } from './hub-years'

describe('courtSheetOf', () => {
  const sheet = courtSheetFixture()

  it('describes the court in its year, the year’s total from the matters’ denominator', () => {
    expect(sheet).toMatchObject({ code: FIXTURE_COURT, level: 'tribunal', county: 'SJ', year: FIXTURE_YEAR, parent: 'CurteadeApelCLUJ' })
    expect(sheet.inYear).toBe(2632)
    expect(sheet.matters.reduce((sum, matter) => sum + matter.count, 0)).toBe(sheet.inYear)
    expect(sheet.total).toBe(9999)
  })

  it('keeps the four counted stages and puts the rest of the year in `other`', () => {
    expect(sheet.stages).toEqual({ fond: 1274, apel: 1104, recurs: 29, contestatie: 190, other: 2632 - 1274 - 1104 - 29 - 190 })
  })

  it('counts its children’s cases of the year, busiest first', () => {
    expect(sheet.children.map((child) => [child.code, child.count])).toEqual([
      ['JudecatoriaZALAU', 4365],
      ['JudecatoriaJIBOU', 2684],
      ['JudecatoriaSIMLEULSILVANIEI', 2617],
    ])
    expect(sheet.partial).toBe(false)
  })

  it('keeps the children without counts, and the sheet partial, when their read failed', () => {
    const failed = courtSheetFixture('failed')
    expect(failed.children.every((child) => child.count === null)).toBe(true)
    expect(failed.partial).toBe(true)
  })

  it('lists its cases without what they are about', () => {
    expect(sheet.cases.rows).toHaveLength(20)
    for (const row of sheet.cases.rows) expect(Object.keys(row)).not.toContain('object')
  })
})

describe('the court’s years', () => {
  const sheet = courtSheetFixture()

  it('offers every year the court holds a case in, the partial ones too, up to its last', () => {
    expect(courtLastYear(sheet)).toBe(2026)
    const held = sheet.years.filter((entry) => entry.count > 0 && entry.year <= 2026).map((entry) => entry.year)
    expect(courtYearChoices(sheet)).toEqual(held)
    expect(courtYearChoices(sheet)).toEqual(expect.arrayContaining([2019, 2023, 2024, 2025, 2026]))
    expect(courtYearChoices(sheet).every((year) => sheet.years.some((entry) => entry.year === year && entry.count > 0))).toBe(true)
    expect(courtYearBars(sheet, 2023).filter((bar) => bar.partial).every((bar) => bar.year < 2023)).toBe(true)
  })

  it('offers no year the pages cannot describe yet: a new one waits for the capture’s years to be read again', () => {
    const years = [JUSTICE_LAST_CAPTURE_YEAR, JUSTICE_LAST_CAPTURE_YEAR + 1].map((year) => ({ year, count: 5 }))
    expect(courtYearChoices({ newestAt: `${JUSTICE_LAST_CAPTURE_YEAR + 1}-01-02`, years })).toEqual([JUSTICE_LAST_CAPTURE_YEAR])
  })

  it('draws every year of the ÎCCJ’s archive partial: none of them is whole, nor compares with another', () => {
    const iccj = { level: 'inalta_curte' as const, newestAt: '2026-07-24', years: [2023, 2024, 2025, 2026].map((year) => ({ year, count: year })) }
    expect(courtYearBars(iccj, 2023).map((bar) => bar.partial)).toEqual([true, true, true, true])
    // The years a reader can pick stay the capture's.
    expect(courtYearChoices(iccj)).toEqual([2023, 2024, 2025, 2026])
  })

  it('knows which levels have courts under them', () => {
    expect(childLevelOf({ courtLevel: 'curte_de_apel' })).toBe('tribunal')
    expect(childLevelOf({ courtLevel: 'tribunal' })).toBe('judecatorie')
    expect(childLevelOf({ courtLevel: 'judecatorie' })).toBeNull()
    expect(childLevelOf({ courtLevel: 'inalta_curte' })).toBeNull()
  })
})
