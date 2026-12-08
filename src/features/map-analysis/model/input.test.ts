import { describe, expect, it } from 'vitest'
import { resolveDefaultSeriesId, resolveReportSeriesId, type MapAnalysisInput, type ReportSeries, type ReportVector } from './input'

function series(id: string, domain: ReportSeries['domain'] = 'uat'): ReportSeries {
  return { id, label: id, unit: 'RON', domain, definition: { id, type: 'line-items-aggregated-yearly' } as unknown as ReportSeries['definition'] }
}

function vector(count: number): ReportVector {
  return { keys: Array.from({ length: count }, (_, index) => String(index + 1)), values: Float64Array.from({ length: count }, (_, index) => index + 1) }
}

type DefaultInput = Pick<MapAnalysisInput, 'series' | 'vectors' | 'activeSeriesId'>

/** The TEST map's shape: a grouped series of four groups (the map's active one), Cheltuieli, and Population. */
function input(counts: Readonly<Record<string, number>>, activeSeriesId: string | undefined): DefaultInput {
  return {
    series: [series('expenses-metro', 'group'), series('expenses'), series('population')],
    vectors: new Map(Object.entries(counts).map(([id, count]) => [id, vector(count)])),
    activeSeriesId,
  }
}

describe('resolveDefaultSeriesId', () => {
  it('opens on the author’s default when it is on the map, whatever its count', () => {
    expect(resolveDefaultSeriesId(input({ 'expenses-metro': 4, expenses: 3186, population: 3186 }, 'expenses'), 'expenses-metro')).toBe('expenses-metro')
  })

  it('ignores an author’s default that is no longer on the map', () => {
    expect(resolveDefaultSeriesId(input({ 'expenses-metro': 4, expenses: 3186 }, 'expenses'), 'gone')).toBe('expenses')
  })

  it('opens on the fullest series when the active one has 4 values', () => {
    expect(resolveDefaultSeriesId(input({ 'expenses-metro': 4, expenses: 3186, population: 3200 }, 'expenses-metro'))).toBe('population')
  })

  it('opens on the active series when it has 8 values or more', () => {
    expect(resolveDefaultSeriesId(input({ 'expenses-metro': 8, expenses: 3186, population: 3200 }, 'expenses-metro'))).toBe('expenses-metro')
    expect(resolveDefaultSeriesId(input({ 'expenses-metro': 4, expenses: 3186, population: 3200 }, 'expenses'))).toBe('expenses')
  })

  it('keeps the active series on a tie for the most values, else the first in the list', () => {
    expect(resolveDefaultSeriesId(input({ 'expenses-metro': 4, expenses: 4, population: 2 }, 'expenses'))).toBe('expenses')
    expect(resolveDefaultSeriesId(input({ 'expenses-metro': 4, expenses: 3186, population: 3186 }, 'expenses-metro'))).toBe('expenses')
  })

  it('takes the fullest series when the active one is missing or not on the map', () => {
    expect(resolveDefaultSeriesId(input({ expenses: 3186, population: 12 }, undefined))).toBe('expenses')
    expect(resolveDefaultSeriesId(input({ expenses: 3186, population: 12 }, 'gone'))).toBe('expenses')
  })

  it('counts a series without values as empty, and has nothing to open on a map without series', () => {
    expect(resolveDefaultSeriesId(input({}, 'expenses-metro'))).toBe('expenses-metro')
    expect(resolveDefaultSeriesId({ series: [], vectors: new Map(), activeSeriesId: undefined })).toBeUndefined()
  })
})

describe('resolveReportSeriesId', () => {
  it('analyses the reader’s series when it is on the map, else the default series', () => {
    const map = input({ 'expenses-metro': 4, expenses: 3186, population: 3200 }, 'expenses-metro')
    expect(resolveReportSeriesId(map, 'expenses-metro', 'population')).toBe('expenses-metro')
    expect(resolveReportSeriesId(map, 'gone', 'population')).toBe('population')
    expect(resolveReportSeriesId(map, undefined)).toBe('population')
  })
})
