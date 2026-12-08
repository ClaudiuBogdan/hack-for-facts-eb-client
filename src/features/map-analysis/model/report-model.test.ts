import { describe, expect, it } from 'vitest'
import type { MapViewerGroupAggregate } from '@/features/map-viewer/model/map-viewer-model'
import type { MapGroupWorkspace } from '@/schemas/advanced-map-analytics'
import {
  buildGroupRows,
  buildReportVector,
  isRawMoney,
  memberSeriesIdOf,
  numbersByKey,
  pairVectors,
  parseReportSearch,
  perInhabitantSeriesOf,
  rampStops,
  resolveVersusId,
  sortGroupRows,
  withReportSearch,
} from './report-model'
import type { ReportSeries } from './input'

/** A series as the report lists it; only the fields the functions under test read are real. */
function series(id: string, overrides: Partial<Omit<ReportSeries, 'definition'>> & { readonly definition?: Record<string, unknown> } = {}): ReportSeries {
  const { definition, ...rest } = overrides
  return {
    id,
    label: id,
    unit: 'RON',
    domain: 'uat',
    ...rest,
    definition: { id, type: 'line-items-aggregated-yearly', filter: { normalization: 'total' }, ...definition } as unknown as ReportSeries['definition'],
  }
}

const expenses = series('expenses')
const population = series('population', { unit: 'loc.', definition: { type: 'geojson-dataset-series' } })
const perCapita = series('per-capita', { unit: 'RON/capita', definition: { filter: { normalization: 'per_capita' } } })
const metro = series('expenses-metro', { domain: 'group', definition: { type: 'map-grouped-value-series', sourceSeriesId: 'expenses' } })

describe('buildReportVector', () => {
  it('keeps the finite values as numbers, ascending, each with its key', () => {
    const vector = buildReportVector(new Map<string, string | undefined>([['b', '20.5'], ['a', '3'], ['c', undefined], ['d', 'n/a'], ['e', '-1']]))
    expect(vector.keys).toEqual(['e', 'a', 'b'])
    expect([...vector.values]).toEqual([-1, 3, 20.5])
  })

  it('orders equal values by key, so the order never changes between renders', () => {
    expect(buildReportVector(new Map([['z', '5'], ['a', '5'], ['m', '5']])).keys).toEqual(['a', 'm', 'z'])
  })

  it('reads a zero as a value and a missing series as no values', () => {
    expect(buildReportVector(new Map([['a', '0']])).keys).toEqual(['a'])
    expect(buildReportVector(undefined).keys).toEqual([])
  })
})

describe('pairVectors', () => {
  it('pairs the keys both series have, x the „față de” series and y the report’s', () => {
    const x = buildReportVector(new Map([['a', '100'], ['b', '200'], ['c', '300']]))
    const y = buildReportVector(new Map([['b', '9'], ['c', '1'], ['d', '5']]))
    const pairs = pairVectors(x, y)
    expect(pairs.keys).toEqual(['c', 'b'])
    expect([...pairs.x]).toEqual([300, 200])
    expect([...pairs.y]).toEqual([1, 9])
  })

  it('never joins a group series to a UAT series: no key is shared (audit 9)', () => {
    const groups = buildReportVector(new Map([['g-tm', '1'], ['g-cj', '2']]))
    const uats = buildReportVector(new Map([['155243', '1'], ['54975', '2']]))
    expect(pairVectors(uats, groups).keys).toEqual([])
  })
})

describe('resolveVersusId', () => {
  it('prefers the reader’s choice, then the author’s default', () => {
    expect(resolveVersusId([expenses, population, perCapita], 'expenses', 'per-capita', 'population')).toBe('per-capita')
    expect(resolveVersusId([expenses, population, perCapita], 'expenses', undefined, 'per-capita')).toBe('per-capita')
  })

  it('ignores a choice that is the report’s own series or is not on the map', () => {
    expect(resolveVersusId([expenses, population], 'expenses', 'expenses')).toBe('population')
    expect(resolveVersusId([expenses, population], 'expenses', 'gone')).toBe('population')
  })

  it('takes Population when it shares the domain, else the next series of the domain', () => {
    expect(resolveVersusId([expenses, perCapita, population], 'expenses')).toBe('population')
    expect(resolveVersusId([expenses, perCapita], 'expenses')).toBe('per-capita')
  })

  it('falls back to a series of another domain only when the domain has no other series', () => {
    const otherMetro = series('other-metro', { domain: 'group' })
    expect(resolveVersusId([expenses, population, metro, otherMetro], 'expenses-metro')).toBe('other-metro')
    expect(resolveVersusId([expenses, population, metro], 'expenses-metro')).toBe('population')
  })

  it('has nothing to offer a map with one series', () => {
    expect(resolveVersusId([expenses], 'expenses')).toBeUndefined()
  })
})

describe('isRawMoney and perInhabitantSeriesOf', () => {
  it('calls a currency total raw money, never a per-inhabitant series or another unit', () => {
    expect(isRawMoney(expenses)).toBe(true)
    expect(isRawMoney(perCapita)).toBe(false)
    expect(isRawMoney(population)).toBe(false)
    expect(isRawMoney(series('share', { unit: '%' }))).toBe(false)
  })

  it('finds a per-inhabitant series of the same domain to point a reader at', () => {
    expect(perInhabitantSeriesOf([expenses, population, perCapita], expenses)?.id).toBe('per-capita')
    expect(perInhabitantSeriesOf([expenses, population], expenses)).toBeUndefined()
    expect(perInhabitantSeriesOf([metro, perCapita], metro)).toBeUndefined()
  })
})

describe('rampStops', () => {
  it('puts a two-colour ramp’s stops at even steps of the value', () => {
    const stops = rampStops({ kind: 'ramp', min: 100, max: 200, colors: ['#fff49e', '#ff1900'] }, 4)
    expect(stops.map((stop) => stop.value)).toEqual([100, 125, 150, 175, 200])
    expect(stops.map((stop) => stop.mix)).toEqual([0, 0.25, 0.5, 0.75, 1])
    expect(stops.every((stop) => stop.from === '#fff49e' && stop.to === '#ff1900')).toBe(true)
  })

  it('walks a ramp of several colours segment by segment', () => {
    const stops = rampStops({ kind: 'ramp', min: 0, max: 10, colors: ['a', 'b', 'c'] }, 4)
    expect(stops.map((stop) => [stop.from, stop.to, Number(stop.mix.toFixed(6))])).toEqual([
      ['a', 'b', 0],
      ['a', 'b', 0.5],
      ['b', 'c', 0],
      ['b', 'c', 0.5],
      ['b', 'c', 1],
    ])
  })
})

describe('buildGroupRows and sortGroupRows', () => {
  const workspace = {
    id: 'ws',
    label: 'Zone',
    groups: [
      { id: 'g1', label: 'Timișoara și vecinii', memberSirutaCodes: ['1', '2', '3'] },
      { id: 'g2', label: 'Cluj-Napoca și vecinii', memberSirutaCodes: ['4', '5'] },
      { id: 'g3', label: '', memberSirutaCodes: ['6'] },
    ],
  } as unknown as MapGroupWorkspace
  const aggregates = new Map<string, MapViewerGroupAggregate>([
    ['g1', { value: '600', status: 'partial', membersWithValue: 2, memberCount: 3 }],
    ['g2', { value: '900', status: 'complete', membersWithValue: 2, memberCount: 2 }],
    ['g3', { value: undefined, status: 'not_additive', membersWithValue: 1, memberCount: 1 }],
  ])
  const memberValues = new Map([['1', 100], ['2', 500], ['4', 450], ['5', 450], ['6', 12]])
  const rows = buildGroupRows({ activeGroupWorkspace: workspace, groupAggregates: aggregates }, memberValues)

  it('takes the value, the status and the counts from the model, never recomputed', () => {
    expect(rows[0]).toMatchObject({ id: 'g1', label: 'Timișoara și vecinii', value: 600, status: 'partial', membersWithValue: 2, memberCount: 3 })
    expect(rows[2]).toMatchObject({ id: 'g3', label: 'g3', value: undefined, status: 'not_additive' })
  })

  it('lists the members the largest first, those without a value last', () => {
    expect(rows[0]!.members).toEqual([{ key: '2', value: 500 }, { key: '1', value: 100 }, { key: '3', value: undefined }])
  })

  it('says when a group’s first member has no value, so another member’s value stands in for „first” (round 2, M-8)', () => {
    // g1's first member is its primary one, '3', which has no value; g2 has no primary, so its first member is '5' by
    // the member order, and it has one.
    const ordered = {
      ...workspace,
      groups: [
        { ...workspace.groups[0]!, primarySirutaCode: '3' },
        { ...workspace.groups[1]!, memberOrder: ['5', '4'] },
      ],
    } as MapGroupWorkspace
    const firstRows = buildGroupRows({ activeGroupWorkspace: ordered, groupAggregates: aggregates }, memberValues)
    expect(firstRows.map((row) => row.firstMemberMissing)).toEqual([true, false])
    expect(rows.map((row) => row.firstMemberMissing)).toEqual([false, false, false])
  })

  it('has no rows without an active group set', () => {
    expect(buildGroupRows({ activeGroupWorkspace: undefined, groupAggregates: new Map() }, undefined)).toEqual([])
  })

  it('sorts by value either way, a group without a value always last', () => {
    expect(sortGroupRows(rows, { key: 'value', descending: true }).map((row) => row.id)).toEqual(['g2', 'g1', 'g3'])
    expect(sortGroupRows(rows, { key: 'value', descending: false }).map((row) => row.id)).toEqual(['g1', 'g2', 'g3'])
  })

  it('sorts by name in Romanian order, and by members with data', () => {
    expect(sortGroupRows(rows, { key: 'label', descending: false }).map((row) => row.id)).toEqual(['g2', 'g3', 'g1'])
    expect(sortGroupRows(rows, { key: 'members', descending: true }).map((row) => row.id)).toEqual(['g2', 'g1', 'g3'])
  })
})

describe('memberSeriesIdOf', () => {
  it('reads a grouped series’ members from its source, a UAT series’ from itself', () => {
    expect(memberSeriesIdOf(metro)).toBe('expenses')
    expect(memberSeriesIdOf(expenses)).toBe('expenses')
    expect(memberSeriesIdOf(series('calc', { domain: 'group', definition: { type: 'aggregated-series-calculation' } }))).toBeUndefined()
  })
})

describe('parseReportSearch and withReportSearch', () => {
  it('never throws: a missing or bad value is the default', () => {
    expect(parseReportSearch({})).toEqual({ seriesId: undefined, versusId: undefined, scale: undefined })
    expect(parseReportSearch({ aSeries: { a: 1 }, aVs: ['x'], aScale: 'cubic' })).toEqual({ seriesId: undefined, versusId: undefined, scale: undefined })
    expect(parseReportSearch({ aSeries: '  ', aScale: 1 })).toEqual({ seriesId: undefined, versusId: undefined, scale: undefined })
  })

  it('reads an id the router parsed as a number', () => {
    expect(parseReportSearch({ aSeries: 2024, aVs: 'population-2021', aScale: 'log' })).toEqual({ seriesId: '2024', versusId: 'population-2021', scale: 'log' })
    expect(parseReportSearch({ aScale: 'lin' }).scale).toBe('linear')
  })

  it('returns every key of the previous search, with only its own changed (the search-merge rule)', () => {
    const next = withReportSearch({ view: 'analysis', series: 'expenses', aVs: 'old', selectedSiruta: 155243 }, { seriesId: 'expenses', scale: 'linear' })
    expect(next).toEqual({ view: 'analysis', series: 'expenses', selectedSiruta: 155243, aSeries: 'expenses', aVs: undefined, aScale: 'lin' })
  })

  it('round-trips, and a default removes its key', () => {
    const written = withReportSearch({}, { seriesId: 'a', versusId: 'b', scale: 'log' })
    expect(parseReportSearch(written)).toEqual({ seriesId: 'a', versusId: 'b', scale: 'log' })
    expect(withReportSearch(written, {})).toEqual({ aSeries: undefined, aVs: undefined, aScale: undefined })
  })
})

describe('numbersByKey', () => {
  it('gives each key its number', () => {
    expect([...numbersByKey(buildReportVector(new Map([['a', '2'], ['b', '1']])))]).toEqual([['b', 1], ['a', 2]])
  })
})
