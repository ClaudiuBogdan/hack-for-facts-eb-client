import { describe, expect, it } from 'vitest'
import { renderHook } from '@testing-library/react'
import { decodePublicMapPayload } from '@/features/advanced-map-analytics/api/advanced-map-analytics-api'
import type { MapSeriesDomainCache, MapSeriesVectorCache } from '@/lib/map-series/interfaces'
import publicRead from './__fixtures__/public-read-test-map.json'
import { mapSeriesIdOf, reportGroupsOf, reportSeriesOf, reportVectorOf, resolveAnalysisSeriesId, useMapAnalysisInput } from './map-analysis-input'
import type { MapViewerGroupAggregate, MapViewerModel } from './map-viewer-model'
import type { MapViewerUatName } from './map-viewer-uat-names'

/**
 * The TEST map's state (Cheltuieli per UAT, Populație, and Cheltuieli grouped by metropolitan area, in the set
 * „Zone metropolitane (TEST)"), with values made up here. Codes are short and made up, except the set's own members.
 */
const mapState = decodePublicMapPayload(structuredClone(publicRead.data)).lastSnapshot.config
const workspace = mapState.groupWorkspaces.find((entry) => entry.id === 'ws-test-metro')!
const metroMembers = workspace.groups.find((group) => group.id === 'g-tm')!.memberSirutaCodes

const EXPENSE_KEYS = Array.from({ length: 12 }, (_, index) => String(2001 + index))

function modelOf(overrides: Partial<MapViewerModel> & { readonly unfiltered?: MapSeriesVectorCache; readonly filtered?: MapSeriesVectorCache } = {}): MapViewerModel {
  const { unfiltered, filtered, ...rest } = overrides
  const unfilteredValuesBySeriesId: MapSeriesVectorCache =
    unfiltered ??
    new Map([
      ['expenses', new Map([...EXPENSE_KEYS.map((key, index) => [key, String(100 + index)] as const), [metroMembers[0]!, '500'], [metroMembers[1]!, '300']])],
      ['population-2021', new Map(EXPENSE_KEYS.map((key, index) => [key, String(1000 + index)] as const))],
      ['expenses-metro', new Map([['g-tm', '800']])],
    ])
  const domainsBySeriesId: MapSeriesDomainCache = new Map([
    ['expenses', { type: 'uat' }],
    ['population-2021', { type: 'uat' }],
    ['expenses-metro', { type: 'group', groupWorkspaceId: 'ws-test-metro' }],
  ] as const)
  return {
    title: 'TEST',
    description: '',
    series: [
      { id: 'expenses', label: 'Cheltuieli', unit: 'RON', definition: mapState.series[0]! },
      // The display unit (`resolveSeriesDisplayUnit`), not the series' own saved one.
      { id: 'population-2021', label: 'Populație', unit: ' persoane ', definition: mapState.series[1]! },
      { id: 'expenses-metro', label: 'Cheltuieli pe zonă metropolitană', unit: 'RON', definition: mapState.series[2]! },
    ],
    activeSeriesId: 'expenses',
    activeSeriesDomain: 'uat',
    activeGroupWorkspace: workspace,
    valuesBySiruta: new Map(),
    unfilteredValuesBySiruta: new Map(),
    groupAggregates: new Map(),
    tableData: {
      valuesBySeriesId: filtered ?? new Map([['expenses', new Map([['2001', '100']])]]),
      unfilteredValuesBySeriesId,
      domainsBySeriesId,
      groupValuesBySeriesId: new Map(),
    },
    bins: { activeBinsPreset: undefined, binsClassification: { palette: [] }, binsCanApply: false, activeNoDataConfig: undefined } as unknown as MapViewerModel['bins'],
    notesBySiruta: new Map(),
    warnings: [],
    status: 'ready',
    mapState,
    mapViewType: 'UAT',
    ...rest,
  }
}

const NAMES = new Map<string, MapViewerUatName>([['2001', { uatName: 'Localitatea 1', countyName: 'Cluj' }]])

describe('the public page’s Analysis input', () => {
  it('describes each series with its display unit, its domain and the period the title card shows', () => {
    const model = modelOf()
    const series = reportSeriesOf({ series: model.series, domainsBySeriesId: model.tableData.domainsBySeriesId, allSeries: mapState.series })
    expect(series.map(({ id, unit, domain, period }) => ({ id, unit, domain, period }))).toEqual([
      { id: 'expenses', unit: 'RON', domain: 'uat', period: '2025' },
      { id: 'population-2021', unit: 'persoane', domain: 'uat', period: '2025' },
      // A grouped series shares its source's period.
      { id: 'expenses-metro', unit: 'RON', domain: 'group', period: '2025' },
    ])
  })

  it('reads every series’ values before value filters, as the table does', () => {
    const { result } = renderHook(() => useMapAnalysisInput(modelOf(), NAMES))
    // The filtered values hold one UAT; the report counts all 14.
    expect(result.current.vectors.get('expenses')?.keys).toHaveLength(14)
    expect(result.current.vectors.get('expenses')?.values[0]).toBe(100)
    expect(result.current.hasValueFilters).toBe(false)
    expect(result.current.uatMeta.get('2001')).toEqual({ name: 'Localitatea 1', county: 'Cluj' })
  })

  it('takes a group’s value and counts from the model (the server’s per-inhabitant value), never summing its members', () => {
    const memberValues = new Map([['expenses', new Map([[metroMembers[0]!, '500'], [metroMembers[1]!, '300']])]])
    const groupAggregates = new Map<string, MapViewerGroupAggregate>([['g-tm', { value: '42.5', status: 'partial', membersWithValue: 2, memberCount: 5 }]])
    const groups = reportGroupsOf({ activeGroupWorkspace: workspace, groupAggregates }, reportVectorOf(memberValues.get('expenses')))
    const row = groups?.rows.find((entry) => entry.id === 'g-tm')
    expect(groups?.workspaceLabel).toBe('Zone metropolitane (TEST)')
    expect(row).toMatchObject({ label: 'Timișoara și vecinii', value: 42.5, status: 'partial', membersWithValue: 2, memberCount: 5 })
    expect(row?.members.slice(0, 2)).toEqual([
      { key: metroMembers[0], value: 500 },
      { key: metroMembers[1], value: 300 },
    ])
    expect(reportGroupsOf({ activeGroupWorkspace: undefined, groupAggregates }, undefined)).toBeUndefined()
  })

  it('keeps the input and each of its parts the same object from one render to the next', () => {
    const model = modelOf()
    const { result, rerender } = renderHook(({ current }) => useMapAnalysisInput(current, NAMES), { initialProps: { current: model } })
    const first = result.current
    rerender({ current: model })
    expect(result.current).toBe(first)
    // A new model object over the same values (another field changed): the vectors are the same ones.
    rerender({ current: { ...model, notesBySiruta: new Map() } })
    expect(result.current.vectors.get('expenses')).toBe(first.vectors.get('expenses'))
    expect(result.current.series).toBe(first.series)
    expect(result.current.uatMeta).toBe(first.uatMeta)
    expect(result.current.groups).toBe(first.groups)
    expect(result.current.classBand).toBe(first.classBand)
    // And so the input itself: the report recomputes nothing.
    expect(result.current).toBe(first)
  })
})

describe('resolveAnalysisSeriesId', () => {
  it('opens on the address’s series, else the map’s own one when it has 8 values or more', () => {
    expect(resolveAnalysisSeriesId(modelOf(), 'population-2021')).toBe('population-2021')
    expect(resolveAnalysisSeriesId(modelOf(), undefined)).toBe('expenses')
    // A series the reader may not choose is no choice.
    expect(resolveAnalysisSeriesId(modelOf(), 'nope')).toBe('expenses')
  })

  it('opens on the fullest series when the map’s own has fewer than 8 values, whatever the model shows now', () => {
    const groupFirst = { ...mapState, activeSeriesId: 'expenses-metro' }
    expect(mapSeriesIdOf(groupFirst, undefined)).toBe('expenses-metro')
    // The answer is the same whether the model already shows it or not: it never depends on itself.
    expect(resolveAnalysisSeriesId(modelOf({ mapState: groupFirst, activeSeriesId: 'expenses-metro' }), undefined)).toBe('expenses')
    expect(resolveAnalysisSeriesId(modelOf({ mapState: groupFirst, activeSeriesId: 'expenses' }), undefined)).toBe('expenses')
  })

  it('opens on the author’s default when there is one', () => {
    const authored = { ...mapState, analysisReport: { ...mapState.analysisReport, defaultSeriesId: 'population-2021' } }
    expect(resolveAnalysisSeriesId(modelOf({ mapState: authored }), undefined)).toBe('population-2021')
    expect(resolveAnalysisSeriesId(modelOf({ mapState: authored }), 'expenses')).toBe('expenses')
  })

  it('decides nothing until the values are in', () => {
    expect(resolveAnalysisSeriesId(modelOf({ status: 'loading' }), undefined)).toBeUndefined()
  })
})
