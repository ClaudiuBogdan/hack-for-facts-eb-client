import { describe, expect, it } from 'vitest'
import { calculateMapSeriesValues } from '@/lib/map-series/calculation'
import type { MapSeriesWarning } from '@/lib/map-series/interfaces'
import { createDefaultAdvancedMapAnalyticsSeries } from '@/schemas/advanced-map-analytics'
import { describeMapWarnings, placeNamesByCode } from './map-warning-lines'

const LABELS: Record<string, string> = { spend: 'Cheltuieli', ratio: 'Raport' }
const PLACES: Record<string, string> = { '1': 'Abrud', '2': 'Turda', '3': 'Cluj-Napoca', '4': 'Dej' }
const describeAll = (...warnings: MapSeriesWarning[]) => describeMapWarnings({ warnings, seriesLabel: (id) => LABELS[id], hasInsDataset: (id) => id === 'spend', placeName: (code) => PLACES[code] })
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

  it('says few places have a value, without figures: the library counts only the places it knows, not the map’s', () => {
    const { problems } = describeAll({ type: 'sparse_coverage', seriesId: 'spend', message: 'Series spend covers 42% of UAT values', details: { coverage: 0.42, definedCount: 1336, totalCount: 3181 } })
    expect(plain(problems)).toEqual(['Cheltuieli: Few places have a value for this series.'])
  })

  it('keeps two series with the same name apart', () => {
    const lines = describeMapWarnings({ warnings: [zero('1', 'a'), zero('1', 'b')], seriesLabel: () => 'Raport', hasInsDataset: () => true, placeName: () => undefined })
    expect(lines.problems).toHaveLength(2)
    expect(new Set(lines.problems.map((line) => line.key)).size).toBe(2)
  })

  it('tells the author of a refused series what to choose', () => {
    const refused = (seriesId: string): MapSeriesWarning => ({ type: 'INS_MAP_SELECTION_REFUSED', seriesId, message: 'The INS selection is refused.' })
    expect(plain(describeAll(refused('spend'), refused('ratio')).problems)).toEqual([
      'Cheltuieli: The saved INS selection is invalid. Edit its period, source coordinates or unit.',
      'Raport: Select an INS dataset to display this series.',
    ])
  })

  it('tells the author of a budget series with growth what to change, and never the API’s own words', () => {
    const refused = (reason: string): MapSeriesWarning => ({ type: 'BUDGET_MAP_SELECTION_REFUSED', seriesId: 'spend', message: 'The budget selection is refused.', details: { reason } })
    expect(plain(describeAll(refused('show_period_growth')).problems)).toEqual(['Cheltuieli: Growth (%) can’t be shown on a map. Turn off “Show growth (%)” for this series.'])
    expect(plain(describeAll(refused('a_later_reason')).problems)).toEqual(['Cheltuieli: The data came with a warning that this page can’t explain yet.'])
  })

  it('puts the API’s own coverage codes in words', () => {
    const ins = (statuses: Record<string, number>): MapSeriesWarning => ({
      type: 'INS_MAP_COVERAGE',
      seriesId: 'spend',
      message: 'INS values use one source selection and shared reference periods; missing observations remain unavailable.',
      details: { datasetCode: 'POP107D', operation: 'latest', statuses },
    })
    expect(describeAll(ins({ OBSERVATION: 3186 }))).toEqual({ problems: [], notes: [] })
    expect(describeAll(ins({ VALUE: 3186 }))).toEqual({ problems: [], notes: [] })
    const some = describeAll(ins({ OBSERVATION: 3000, UNRESOLVED_TERRITORY: 186 }))
    expect(some.problems).toEqual([])
    expect(plain(some.notes)).toEqual(['Cheltuieli: INS has no value for some places.'])

    const uploaded = describeAll({ type: 'UPLOADED_MAP_COVERAGE', seriesId: 'spend', message: 'Uploaded rows outside the selected map boundaries are unavailable in this view.', details: { excludedRows: 2, granularity: 'County' } })
    expect(plain(uploaded.problems)).toEqual(['Cheltuieli: 2 rows of the uploaded data have no place in this view of the map.'])
  })

  it('never shows the English of a code it does not know', () => {
    const { problems } = describeAll({ type: 'SOMETHING_NEW', seriesId: 'spend', message: 'A new server sentence.', details: { internalId: 7 } })
    expect(plain(problems)).toEqual(['Cheltuieli: The data came with a warning that this page can’t explain yet.'])
  })

  it('tells why a group has no value', () => {
    const group = (reason?: string): MapSeriesWarning => ({ type: 'missing_population', seriesId: 'ratio', message: 'x', details: { groupId: 'g1', reason } })
    expect(plain(describeAll(group('normalization_unavailable')).problems)).toEqual(['Raport: Population is missing for some UATs.'])
    expect(plain(describeAll(group('source_unavailable_member'), group('source_filtered_member')).problems)).toEqual(['Raport: Some groups have no value because data is missing for some of their members.'])
  })

  it('reads the library’s own warnings: a per-inhabitant calculation cannot be summed by group', () => {
    const spend = { ...createDefaultAdvancedMapAnalyticsSeries('line-items-aggregated-yearly'), id: 'spend' }
    if (spend.type !== 'line-items-aggregated-yearly') throw new Error('unexpected default')
    spend.filter = { ...spend.filter, normalization: 'per_capita' }
    const ratio = { ...createDefaultAdvancedMapAnalyticsSeries('aggregated-series-calculation'), id: 'ratio' }
    if (ratio.type !== 'aggregated-series-calculation') throw new Error('unexpected default')
    ratio.calculation = { op: 'sum', args: ['spend', 'spend'] }
    const byGroup = { ...createDefaultAdvancedMapAnalyticsSeries('map-grouped-value-series'), id: 'group', sourceSeriesId: 'ratio', groupWorkspaceId: 'w', aggregation: 'sum' as const }
    const { warnings } = calculateMapSeriesValues({
      series: [spend, ratio, byGroup],
      baseValuesBySeriesId: new Map([['spend', new Map([['1', '10']])]]),
      groupWorkspaces: [{ id: 'w', label: 'Zone', groups: [{ id: 'g1', label: 'Unu', memberSirutaCodes: ['1'] }] }],
    } as unknown as Parameters<typeof calculateMapSeriesValues>[0])
    const { problems } = describeMapWarnings({ warnings, seriesLabel: (id) => ({ group: 'Pe grupuri' })[id], hasInsDataset: () => true, placeName: () => undefined })
    expect(plain(problems)).toEqual(['Pe grupuri: A series calculated per inhabitant can’t be added up by group. Group the series it is calculated from.'])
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
    expect(plain(describeAll({ type: 'bins_invalid_config', message: 'Invalid bins configuration.', details: { errors: ['Bin 2 overlaps with bin 1.', 'x'] } }).problems)).toEqual([
      'Colours: Invalid bins configuration. Bin 2 overlaps with bin 1.',
    ])
  })
})

describe('placeNamesByCode', () => {
  it('adds the county only to a name that more than one place has', () => {
    const names = placeNamesByCode([
      ['1', { uatName: 'Fântânele', countyName: 'Arad' }],
      ['2', { uatName: 'Fântânele', countyName: 'Cluj' }],
      ['3', { uatName: 'Turda', countyName: 'Cluj' }],
      ['4', { uatName: '', countyName: 'Cluj' }],
    ])
    expect([...names]).toEqual([
      ['1', 'Fântânele (Arad)'],
      ['2', 'Fântânele (Cluj)'],
      ['3', 'Turda'],
    ])
  })
})
