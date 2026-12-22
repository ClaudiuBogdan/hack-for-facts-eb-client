import { describe, expect, it } from 'vitest'
import { JUDICIAL_COURT_LEVELS } from '@/schemas/judicial'
import { JUSTICE_HUB_SNAPSHOT as snapshot } from './hub-snapshot'
import {
  courtsOf,
  echrJudgmentsTotal,
  filledYears,
  firstCaseYear,
  hubYearBars,
  judecatoriiPerThousand,
  lastCaptureYear,
  levelCount,
  mattersIn,
  stageMatrix,
  stageTotal,
} from './hub-model'
import { STAGE_KEYS } from './judicial-model'

describe('the front door snapshot', () => {
  it('describes the year before its newest case’s, its levels adding up to the year', () => {
    expect(snapshot.year).toBe(lastCaptureYear(snapshot) - 1)
    const levels = JUDICIAL_COURT_LEVELS.reduce((sum, level) => sum + levelCount(snapshot, level), 0)
    expect(levels).toBe(snapshot.cases.inYear)
    expect(snapshot.courts).toHaveLength(247)
  })

  it('is one read: its years, its courts and its matters each add up to the totals it says', () => {
    const sum = (counts: readonly number[]) => counts.reduce((total, count) => total + count, 0)
    expect(sum(snapshot.cases.byYear.map((year) => year.count))).toBe(snapshot.cases.total)
    expect(sum(snapshot.courts.map((court) => court.cases))).toBe(snapshot.cases.total)
    expect(sum(snapshot.courts.map((court) => court.casesInYear))).toBe(snapshot.cases.inYear)
    expect(sum(snapshot.matters.inYear.map((matter) => matter.count))).toBe(snapshot.cases.inYear)
    expect(snapshot.asOf.portalModifiedAt.slice(0, 10) <= snapshot.capturedAt).toBe(true)
  })
})

describe('mattersIn', () => {
  it('lists each matter once, the ÎCCJ labels merged into the Portal codes, adding up to the year', () => {
    const matters = mattersIn(snapshot, 'toate')
    expect(new Set(matters.map((matter) => matter.key)).size).toBe(matters.length)
    expect(matters.length).toBeLessThanOrEqual(12)
    expect(matters.reduce((sum, matter) => sum + matter.count, 0)).toBe(snapshot.cases.inYear)
  })
})

describe('stageMatrix', () => {
  it('adds every level’s row up to the level’s total, the rest of the stages in `other`', () => {
    const matrix = stageMatrix(snapshot)
    for (const level of JUDICIAL_COURT_LEVELS) {
      const row = matrix[level]
      if (!row) continue
      const sum = [...STAGE_KEYS, 'other' as const].reduce((total, key) => total + row[key], 0)
      expect(sum).toBe(levelCount(snapshot, level))
    }
    expect(stageTotal(snapshot, 'apel')).toBeGreaterThan(0)
  })

  it('counts the ÎCCJ’s appeals in the interest of the law among the other stages, not as revisions or annulment appeals', () => {
    const ril = snapshot.stages.find((stage) => stage.stage === 'Recurs în interesul legii')?.byLevelInYear.inalta_curte ?? 0
    expect(ril).toBeGreaterThan(0)
    const iccj = stageMatrix(snapshot).inalta_curte
    expect(iccj?.extraordinare).toBe(0)
    expect(iccj?.other).toBeGreaterThanOrEqual(ril)
  })
})

describe('courtsOf', () => {
  it('ranks a level’s courts by the year’s cases, their shares adding up to the level', () => {
    const courts = courtsOf(snapshot, 'tribunal')
    expect(courts[0]?.code).toBe('TribunalulBUCURESTI')
    expect(courts.reduce((sum, court) => sum + court.share, 0)).toBeCloseTo(1)
    for (let index = 1; index < courts.length; index += 1) expect(courts[index - 1]!.count).toBeGreaterThanOrEqual(courts[index]!.count)
  })
})

describe('judecatoriiPerThousand', () => {
  const population = { year: snapshot.year, national: 1_000_000, byCounty: new Map([['CJ', 100_000], ['B', 200_000], ['XX', 5]]) }

  it('rates the county’s judecătorii and the country on the same basis', () => {
    const layer = judecatoriiPerThousand(snapshot, population)
    const cluj = snapshot.courts.filter((court) => court.level === 'judecatorie' && court.county === 'CJ').reduce((sum, court) => sum + court.casesInYear, 0)
    expect(layer?.values.find((county) => county.code === 'CJ')?.value).toBeCloseTo((cluj / 100_000) * 1000)
    expect(layer?.national).toBeCloseTo((levelCount(snapshot, 'judecatorie') / 1_000_000) * 1000)
    // A county with residents and no judecătorie is missing, never a zero.
    expect(layer?.missingCounties).toEqual(['XX'])
  })

  it('draws no rate when the population is of another year', () => {
    expect(judecatoriiPerThousand(snapshot, { ...population, year: snapshot.year - 1 })).toBeNull()
  })
})

describe('the years and decisions', () => {
  it('marks the years before the capture went whole as partial and the last one as running', () => {
    const bars = hubYearBars(snapshot)
    // The capture is dense from 2023, whatever year the snapshot describes: a new year does not make 2023 partial.
    expect(hubYearBars({ ...snapshot, year: 2026 }).filter((bar) => bar.partial).map((bar) => bar.year)).toEqual([2019, 2020, 2021, 2022])
    expect(bars[bars.length - 1]).toMatchObject({ year: lastCaptureYear(snapshot), running: true })
  })

  it('counts the ECHR judgments once each', () => {
    expect(echrJudgmentsTotal(snapshot)).toBe(snapshot.decisions.echrJudgments.reduce((sum, entry) => sum + entry.count, 0))
  })
})

describe('every retained year (JC26-UI-01)', () => {
  it('knows the earliest year the capture holds a case in', () => {
    expect(firstCaseYear(snapshot)).toBe(1956)
  })

  it('keeps the CCR decision captured before 2013, the years between drawn empty', () => {
    const ccr = filledYears(snapshot.decisions.ccrByYear)
    expect(ccr[0]).toEqual({ key: '2002', count: 1 })
    expect(ccr.find((entry) => entry.key === '2007')).toEqual({ key: '2007', count: 0 })
    expect(ccr.map((entry) => entry.key)).toEqual(Array.from({ length: ccr.length }, (_, index) => String(2002 + index)))
    expect(ccr.reduce((sum, entry) => sum + entry.count, 0)).toBe(snapshot.decisions.ccrByYear.reduce((sum, entry) => sum + entry.count, 0))
    expect(filledYears([])).toEqual([])
  })
})
