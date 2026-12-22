import { describe, expect, it } from 'vitest'
import type { MapSeriesWarning } from '@/lib/map-series/interfaces'
import { describeMapWarnings } from './map-warning-lines'

const LABELS: Record<string, string> = { spend: 'Cheltuieli', ratio: 'Raport' }
const PLACES: Record<string, string> = { '1': 'Abrud', '2': 'Turda', '3': 'Cluj-Napoca', '4': 'Dej' }
const describeAll = (...warnings: MapSeriesWarning[]) => describeMapWarnings({ warnings, seriesLabel: (id) => LABELS[id], placeName: (code) => PLACES[code] })
const plain = (lines: readonly { title: string; text: string }[]) => lines.map(({ title, text }) => `${title}: ${text}`)
const zero = (sirutaCode: string, seriesId = 'ratio'): MapSeriesWarning => ({ type: 'divide_by_zero', seriesId, sirutaCode, message: `Division by zero in ${seriesId}` })

describe('describeMapWarnings', () => {
  it('names the series and never shows ids, codes or the library’s English', () => {
    const { problems } = describeAll({ type: 'missing_dependency', seriesId: 'ratio', dependencySeriesId: 'gone', message: 'Calculation series depends on missing series gone' })
    expect(plain(problems)).toEqual(['Raport: Part of this series could not be calculated.'])
  })

  it('gives a deleted series the section’s name', () => {
    const { problems } = describeAll({ type: 'missing_dependency', seriesId: 'gone', message: 'Series gone is missing and cannot be evaluated' })
    expect(plain(problems)).toEqual(['Data series: Part of this series could not be calculated.'])
  })

  it('merges repeats into one line that names the places, and says when there are more', () => {
    expect(plain(describeAll(zero('1'), zero('2')).problems)).toEqual(['Raport: Some values divide by zero and are left out: Abrud, Turda.'])
    expect(plain(describeAll(zero('1'), zero('2'), zero('3'), zero('4')).problems)).toEqual(['Raport: Some values divide by zero and are left out: Abrud, Turda, Cluj-Napoca and others.'])
    // A key without a name (a group, a place not loaded yet) is not shown as a code.
    expect(plain(describeAll(zero('99')).problems)).toEqual(['Raport: Some values divide by zero and are left out.'])
    // One named and one unnamed: the list is not the whole story.
    expect(plain(describeAll(zero('1'), zero('99')).problems)).toEqual(['Raport: Some values divide by zero and are left out: Abrud and others.'])
  })

  it('keeps different series and problems apart', () => {
    expect(describeAll(zero('1'), zero('1', 'spend'), { type: 'mixed_unit', seriesId: 'ratio', message: 'x' }).problems).toHaveLength(3)
  })

  it('counts how many places have a value', () => {
    const { problems } = describeAll({ type: 'sparse_coverage', seriesId: 'spend', message: 'Series spend covers 42% of UAT values', details: { coverage: 0.42, definedCount: 1336, totalCount: 3181 } })
    expect(plain(problems)).toEqual(['Cheltuieli: Few UATs have a value for this series: 1,336 of 3,181.'])
  })

  it('reads budgets of a larger territory as a note, and unmatched ones as a problem', () => {
    const lines = describeAll({ type: 'BUDGET_MAP_COVERAGE', seriesId: 'spend', message: 'x', details: { outsideViewRows: 1, unresolvedRows: 3, unavailableTerritories: [] } })
    expect(plain(lines.problems)).toEqual(["Cheltuieli: Some budgets couldn't be matched to a place on the map."])
    expect(lines.notes).toHaveLength(1)
    expect(lines.notes[0]?.text).toMatch(/larger territory/)
  })

  it('mentions the population only when some of it is older or missing', () => {
    const population = (carried: number, missing: number) =>
      describeAll({ type: 'population_provenance', seriesId: 'spend', message: 'x', details: { year: 2025, carried, missing, maxAge: 2, oldestSourceYear: 2023 } })
    expect(population(0, 0)).toEqual({ problems: [], notes: [] })
    expect(plain(population(12, 0).notes)).toEqual(['Cheltuieli: 12 places use an older population, the oldest from 2023.'])
    expect(population(12, 0).problems).toEqual([])
    expect(plain(population(0, 3).problems)).toEqual(['Cheltuieli: Population is missing for 3 places.'])
  })

  it('shows an invalid filter rule once, under Filters, with its own words', () => {
    const rule = { ruleId: 'r1', ruleIndex: 0 }
    const { problems } = describeAll(
      { type: 'value_filter_stats_insufficient_sample', message: 'Too few values.', seriesId: 'spend', details: rule },
      { type: 'value_filter_invalid_rule', message: 'Value filter rule 1 is invalid: Too few values.', seriesId: 'spend', details: rule },
    )
    expect(plain(problems)).toEqual(['Filters: Value filter rule 1 is invalid: Too few values.'])
  })

  it('puts colour problems under Colours, with their own words', () => {
    expect(plain(describeAll({ type: 'bins_invalid_config', message: 'Invalid bins configuration.', details: { errors: ['x'] } }).problems)).toEqual(['Colours: Invalid bins configuration.'])
  })
})
