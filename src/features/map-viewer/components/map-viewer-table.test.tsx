import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { formatAdvancedMapAnalyticsSeriesValue } from '@/components/maps/advanced-map-analytics/advanced-map-analytics-formatting'
import {
  buildAdvancedMapAnalyticsTableRows,
  type AdvancedMapAnalyticsTableRowsResult,
  type AdvancedMapAnalyticsTableUatMetadata,
} from '@/components/maps/advanced-map-analytics/advanced-map-analytics-table-rows'
import type { AdvancedMapAnalyticsTableRowMode } from '@/components/maps/advanced-map-analytics/advanced-map-analytics-table-types'
import { useAdvancedMapAnalyticsSeriesData } from '@/hooks/useAdvancedMapAnalyticsSeriesData'
import { buildGroupingValuesBySiruta } from '@/lib/map-series/grouping'
import type { FinancialMapGroupValue, MapSeriesVectorCache } from '@/lib/map-series/interfaces'
import {
  AdvancedMapAnalyticsUrlStateSchema,
  MapSupportedSeriesSchema,
  createDefaultAdvancedMapAnalyticsSeries,
  createDefaultAdvancedMapAnalyticsValueFilterRule,
  type MapGroupWorkspace,
  type MapSupportedSeries,
} from '@/schemas/advanced-map-analytics'
import { fireEvent, render, screen, within } from '@/test/test-utils'
import publicRead from '../model/__fixtures__/public-read-test-map.json'
import { buildGroupAggregates, type MapViewerGroupAggregate, type MapViewerModel, type MapViewerTableData } from '../model/map-viewer-model'
import { buildUatHover, type MapViewerTarget } from '../map/map-viewer-layers'
import { parseMapViewerOptions } from '../model/map-viewer-options'
import { useMapViewerData } from '../model/use-map-viewer-data'
import { MapViewerTable, buildMapViewerTableRows } from './map-viewer-table'

const fetchPayload = vi.hoisted(() => vi.fn())
const fetchGrouped = vi.hoisted(() => vi.fn())
const fetchPopulation = vi.hoisted(() => vi.fn())
const NAMES = vi.hoisted(() => {
  const names: Record<string, string> = {
    '1001': 'Alba',
    '1002': 'Bârsa',
    '1003': 'Cetate',
    '1004': 'Dealu',
    '155243': 'Timișoara',
    '54975': 'Cluj-Napoca',
    '60419': 'Constanța',
    '95060': 'Iași',
  }
  for (let i = 0; i < 250; i += 1) names[String(2000 + i)] = `Sat ${i}`
  return names
})
const geometry = vi.hoisted(() => ({
  data: {
    type: 'FeatureCollection',
    features: Object.entries(NAMES).map(([natcode, name]) => ({ type: 'Feature', geometry: null, properties: { natcode, name, county: 'Brașov', natLevName: 'Comuna' } })),
  } as unknown,
  isLoading: false,
  isFetching: false,
  error: null,
}))

vi.mock('@/features/advanced-map-analytics/api/advanced-map-analytics-transport', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/advanced-map-analytics/api/advanced-map-analytics-transport')>()),
  fetchPublicMapPayload: fetchPayload,
}))
vi.mock('@/features/advanced-map-analytics/analytics-map-warmup', () => ({ warmAdvancedAnalyticsMapResources: vi.fn() }))
vi.mock('@/lib/auth', () => ({ useOptionalUser: () => null, hasAuthSession: () => false }))
vi.mock('@/lib/api/map-series', () => ({ fetchGroupedSeriesData: fetchGrouped }))
vi.mock('@/lib/api/map-population', () => ({ fetchMapPopulation: fetchPopulation }))
// The cells' own text, watched to count how many rows render.
vi.mock('../map/map-viewer-layers', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../map/map-viewer-layers')>()
  return { ...actual, buildUatHover: vi.fn(actual.buildUatHover) }
})
vi.mock('@/hooks/useGeoJson', () => ({
  useGeoJsonData: () => geometry,
  geoJsonQueryOptions: (mapViewType: string) => ({ queryKey: ['geoJsonData', mapViewType] }),
}))

const NO_DATA = 'No data'

/** A value as the table writes it; jest-dom compares text with its spaces (the currency's no-break one) collapsed. */
function shown(value: string | undefined, unit: string | undefined): string {
  return formatAdvancedMapAnalyticsSeriesValue(value, unit).replace(/\s+/g, ' ')
}
const EXCLUDED = "excluded by the map's filters"

beforeEach(() => {
  fetchPayload.mockReset()
  fetchGrouped.mockReset().mockResolvedValue(publicRead.data.groupedSeriesData)
  fetchPopulation.mockReset().mockResolvedValue([])
})

afterEach(() => {
  vi.restoreAllMocks()
})

// ── the recorded TEST map, with its two group sets ────────────────────────────

type RecordedState = Record<string, unknown> & { series: Array<Record<string, unknown>> }

function recordedRead(edit?: (state: RecordedState) => void): unknown {
  const data = structuredClone(publicRead.data) as unknown as { snapshot: { state: RecordedState } }
  edit?.(data.snapshot.state)
  return data
}

function seriesOf(state: RecordedState, id: string): Record<string, unknown> {
  const entry = state.series.find((series) => series.id === id)
  if (!entry) throw new Error(`Missing series ${id}`)
  return entry
}

/** The viewer's model and, for the same state, the series data the editor's table is built from. */
function useViewerAndEditorData() {
  const model = useMapViewerData({ kind: 'public', publicId: '73dyMJXG1FLg' }, parseMapViewerOptions({}))
  const data = useAdvancedMapAnalyticsSeriesData({
    series: model.mapState.series,
    granularity: model.mapViewType,
    groupWorkspaces: model.mapState.groupWorkspaces,
    activeGroupWorkspaceId: model.mapState.activeGroupWorkspaceId,
    activeSeriesId: model.activeSeriesId,
    defaultCurrency: 'RON',
    defaultInflationAdjusted: false,
    valueFilterRules: model.mapState.valueFilters.rules,
    enabled: model.mapState.series.length > 0,
  })
  return { model, data }
}

async function loadRecorded(edit: (state: RecordedState) => void) {
  fetchPayload.mockResolvedValue(recordedRead(edit))
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  function Wrapper({ children }: Readonly<{ children: ReactNode }>) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>
  }
  const { result } = renderHook(() => useViewerAndEditorData(), { wrapper: Wrapper })
  await waitFor(() => {
    expect(result.current.model.status).toBe('ready')
    expect(result.current.data.isLoading).toBe(false)
    expect(result.current.data.valuesBySeriesId.get('expenses')?.size ?? 0).toBeGreaterThan(0)
  })
  return result.current
}

function metadataOf(): Map<string, AdvancedMapAnalyticsTableUatMetadata> {
  return new Map(Object.entries(NAMES).map(([code, name]) => [code, { uatName: `Comuna ${name}`, countyName: 'Brașov' }]))
}

/**
 * The editor's table rows: the builder called as the editor's workspace calls it (`map-analytics-workspace.tsx`), with
 * its columns (the active group set's enabled series) and its filtered values, a switched-off series' unfiltered ones.
 */
function editorRows(
  model: MapViewerModel,
  data: ReturnType<typeof useAdvancedMapAnalyticsSeriesData>,
  rowMode: AdvancedMapAnalyticsTableRowMode,
): AdvancedMapAnalyticsTableRowsResult {
  const enabledSeries = model.series.map((series) => series.definition)
  return buildAdvancedMapAnalyticsTableRows({
    rowMode,
    activeGroupWorkspace: model.activeGroupWorkspace,
    seriesColumns: model.series.map(({ id, label, unit }) => ({ id, label, unit })),
    enabledSeries,
    valuesBySeriesId: new Map([...data.unfilteredValuesBySeriesId, ...data.valuesBySeriesId]),
    mapValuesBySeriesId: data.mapValuesBySeriesId,
    domainsBySeriesId: data.domainsBySeriesId,
    groupValuesBySirutaCode: buildGroupingValuesBySiruta({ groupWorkspaces: model.mapState.groupWorkspaces }),
    uatMetadataBySirutaCode: metadataOf(),
    activeSeriesId: model.activeSeriesId,
    showMemberValues: true,
    unknownCountyLabel: 'Unknown county',
    groupValuesBySeriesId: data.groupValuesBySeriesId,
  })
}

function columnIndexOf(label: string): number {
  const index = screen.getAllByRole('columnheader').findIndex((header) => header.textContent?.includes(label))
  if (index < 0) throw new Error(`No column ${label}`)
  return index
}

function cellsOf(name: string): Element[] {
  const row = screen.getByRole('rowheader', { name: new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`) }).closest('tr')
  if (!row) throw new Error(`No row ${name}`)
  return [...row.children]
}

it('calls every cell of a refused series unavailable, in groups and in places, and leaves the others', async () => {
  const { model } = await loadRecorded((state) => {
    state.activeSeriesId = 'expenses'
  })
  // A series of group values: without the refusal, a place's cell under it is a dash.
  const refusedSeriesIds = new Set(['expenses-metro'])
  render(<MapViewerTable model={{ ...model, refusedSeriesIds }} mode="page" height={480} selected={null} onSelect={vi.fn()} />)
  const columnOf = (id: string) => {
    const label = model.series.find((series) => series.id === id)!.label
    return screen.getAllByRole('columnheader').findIndex((header) => header.querySelector(`[title="${label}"]`) !== null)
  }
  const cellsUnder = () => screen.getAllByRole('rowheader').map((header) => [...header.closest('tr')!.children])
  for (const view of [undefined, 'UATs']) {
    if (view) fireEvent.click(screen.getByRole('radio', { name: view }))
    for (const cells of cellsUnder()) {
      expect(cells[columnOf('expenses-metro')]).toHaveTextContent('Serie indisponibilă')
      expect(cells[columnOf('expenses-metro')]).not.toHaveTextContent('have data')
      expect(cells[columnOf('expenses')]).not.toHaveTextContent('Serie indisponibilă')
    }
  }
})

describe('MapViewerTable on the recorded map with two group sets', () => {
  it.each([
    // The set's series and those of no set (population), as the reader may choose them.
    ['ws-test-metro', ['expenses', 'population-2021', 'expenses-metro']],
    ['ws-test-far', ['expenses', 'population-2021']],
  ] as const)('shows the editor’s group rows and totals in the Groups view: %s', async (workspaceId, viewSeries) => {
    const { model, data } = await loadRecorded((state) => {
      state.activeGroupWorkspaceId = workspaceId
      seriesOf(state, 'expenses').groupWorkspaceId = workspaceId
      state.activeSeriesId = 'expenses'
    })
    expect(model.activeGroupWorkspace?.id).toBe(workspaceId)
    expect(model.series.map((series) => series.id)).toEqual(viewSeries)

    for (const rowMode of ['group_rows', 'group_rows_with_members'] as const) {
      const editor = editorRows(model, data, rowMode)
      // The viewer's rows come from the model's own caches; the editor's from its own series-data call.
      const viewer = buildMapViewerTableRows({ model, rowMode, uatMetadataBySirutaCode: metadataOf(), unknownCountyLabel: 'Unknown county' })
      expect(viewer.rows).toEqual(editor.rows)
      expect(viewer.groupAggregatesByRowId).toEqual(editor.groupAggregatesByRowId)
      expect(viewer.hiddenUngroupedUatCount).toBe(editor.hiddenUngroupedUatCount)
    }

    render(<MapViewerTable model={model} mode="page" height={480} selected={null} onSelect={vi.fn()} />)
    fireEvent.click(screen.getByRole('radio', { name: 'Groups' }))
    const editor = editorRows(model, data, 'group_rows')
    expect(editor.rows.length).toBe(model.activeGroupWorkspace?.groups.length)
    expect(screen.getAllByRole('rowheader').map((header) => header.textContent).sort()).toEqual(editor.rows.map((row) => row.uatName).sort())
    // The population request is mocked empty here: its column has no values to compare.
    const valued = model.series.filter((series) => series.id !== 'population-2021')
    for (const row of editor.rows) {
      const cells = cellsOf(row.uatName)
      for (const series of valued) {
        const cell = cells[columnIndexOf(series.label)]
        const value = row.valuesBySeriesId[series.id]
        expect(value).toBeDefined()
        expect(cell).toHaveTextContent(shown(value, series.unit))
        const aggregate = editor.groupAggregatesByRowId.get(row.rowId ?? '')?.[series.id]
        if (aggregate) expect(cell).toHaveTextContent(`${aggregate.membersWithValue} of ${aggregate.memberCount} members have data`)
      }
    }
  })

  it('keeps a UAT a saved value filter removes, with its value and the marker, and totals before filters', async () => {
    const { model, data } = await loadRecorded((state) => {
      seriesOf(state, 'expenses').groupWorkspaceId = 'ws-test-metro'
      state.activeSeriesId = 'expenses'
      // The filter removes the whole Timișoara group (3.45 bn), as in the model's test.
      const rule = createDefaultAdvancedMapAnalyticsValueFilterRule()
      rule.operator = 'lt'
      rule.value = 3_000_000_000
      state.valueFilters = { rules: [rule] }
    })
    expect(data.valuesBySeriesId.get('expenses')?.get('155243')).toBeUndefined()
    const unfiltered = data.unfilteredValuesBySeriesId.get('expenses')?.get('155243')
    expect(unfiltered).toBeDefined()
    const expenses = model.series.find((series) => series.id === 'expenses')
    const unit = expenses?.unit
    const label = expenses?.label ?? 'expenses'

    render(<MapViewerTable model={model} mode="page" height={480} selected={null} onSelect={vi.fn()} />)
    const member = cellsOf('Comuna Timișoara')[columnIndexOf(label)]
    expect(member).toHaveTextContent(shown(unfiltered, unit))
    expect(member).toHaveTextContent(EXCLUDED)
    expect(member).not.toHaveTextContent(NO_DATA)
    const group = cellsOf('Timișoara și vecinii')[columnIndexOf(label)]
    expect(group).toHaveTextContent(shown(model.groupAggregates.get('g-tm')?.value, unit))
    expect(group).toHaveTextContent('5 of 5 members have data')
    expect(group).toHaveTextContent(EXCLUDED)
    expect(cellsOf('Cluj-Napoca și vecinii')[columnIndexOf(label)]).not.toHaveTextContent(EXCLUDED)
  })
})

// ── a hand-made map ───────────────────────────────────────────────────────────

function execution(id: string, normalization: 'total' | 'per_capita' = 'total'): MapSupportedSeries {
  const series = createDefaultAdvancedMapAnalyticsSeries('line-items-aggregated-yearly')
  if (series.type !== 'line-items-aggregated-yearly') throw new Error('Expected an execution series.')
  return { ...series, id, enabled: true, groupWorkspaceId: 'ws', filter: { ...series.filter, normalization } }
}

const WORKSPACE: MapGroupWorkspace = {
  id: 'ws',
  key: 'ws',
  label: 'Zone',
  groups: [
    { id: 'g-a', label: 'Zona A', memberSirutaCodes: ['1001', '1002', '1003'] },
    { id: 'g-b', label: 'Zona B', memberSirutaCodes: ['1004'] },
  ],
}

interface Fixture {
  readonly series?: readonly { id: string; label: string; unit?: string; definition: MapSupportedSeries }[]
  readonly unfiltered?: MapSeriesVectorCache
  readonly filtered?: MapSeriesVectorCache
  readonly workspace?: MapGroupWorkspace | null
  readonly groupAggregates?: Map<string, MapViewerGroupAggregate>
  readonly groupValuesBySeriesId?: Map<string, Map<string, FinancialMapGroupValue>>
  readonly model?: Partial<MapViewerModel>
}

const VALUES: MapSeriesVectorCache = new Map([
  ['expenses', new Map([['1001', '10'], ['1002', '30'], ['1004', '5']])],
  ['other', new Map([['1001', '7']])],
])

function setup(fixture: Fixture = {}): MapViewerModel {
  const series = (
    fixture.series ?? [
      { id: 'expenses', label: 'Cheltuieli', definition: execution('expenses') },
      { id: 'other', label: 'Altele', definition: execution('other') },
    ]
  ).map((entry) => ({ ...entry, unit: entry.unit }))
  const unfiltered = fixture.unfiltered ?? VALUES
  const filtered = fixture.filtered ?? unfiltered
  const workspace = fixture.workspace === null ? undefined : (fixture.workspace ?? WORKSPACE)
  const active = series[0]?.id
  const domains = new Map(series.map((entry) => [entry.id, entry.definition.type === 'map-grouped-value-series' ? { type: 'group' as const, groupWorkspaceId: 'ws' } : { type: 'uat' as const }]))
  const tableData: MapViewerTableData = {
    valuesBySeriesId: filtered,
    unfilteredValuesBySeriesId: unfiltered,
    domainsBySeriesId: domains,
    groupValuesBySeriesId: fixture.groupValuesBySeriesId ?? new Map(),
  }
  return {
    title: 'Harta de test',
    description: '',
    series,
    activeSeriesId: active,
    activeSeriesDomain: 'uat',
    activeGroupWorkspace: workspace,
    valuesBySiruta: (active ? filtered.get(active) : undefined) ?? new Map(),
    unfilteredValuesBySiruta: (active ? unfiltered.get(active) : undefined) ?? new Map(),
    groupAggregates: fixture.groupAggregates ?? new Map(),
    tableData,
    bins: { activeBinsPreset: undefined, binsClassification: { groupsBySiruta: new Map(), palette: [], warnings: [] }, binsCanApply: false, activeNoDataConfig: undefined },
    notesBySiruta: new Map(),
    warnings: [],
    status: 'ready',
    mapState: AdvancedMapAnalyticsUrlStateSchema.parse({ groupWorkspaces: workspace ? [workspace] : [], activeGroupWorkspaceId: workspace?.id }),
    mapViewType: 'UAT',
    ...fixture.model,
  }
}

function renderTable(
  fixture: Fixture = {},
  props: Partial<{ mode: 'page' | 'embed'; height: number; selected: MapViewerTarget | null; onSelect: (target: unknown) => void }> = {},
) {
  const model = setup(fixture)
  return render(
    <div style={{ width: 360 }}>
      <MapViewerTable model={model} mode={props.mode ?? 'page'} height={props.height ?? 480} selected={props.selected ?? null} onSelect={props.onSelect ?? vi.fn()} />
    </div>,
  )
}

describe('MapViewerTable values', () => {
  it('writes a missing value as no data, never 0', () => {
    renderTable()
    // Groups with UATs is the default with groups; Cetate has no value, Bârsa none for "Altele".
    expect(screen.getByRole('radio', { name: 'Groups with UATs' })).toHaveAttribute('aria-checked', 'true')
    const cetate = cellsOf('Comuna Cetate')
    expect(cetate[columnIndexOf('Cheltuieli')]).toHaveTextContent(NO_DATA)
    expect(cellsOf('Comuna Bârsa')[columnIndexOf('Altele')]).toHaveTextContent(NO_DATA)
    expect(cetate[columnIndexOf('Cheltuieli')]?.textContent).not.toMatch(/(^|\D)0(\D|$)/)
    // A group adds the members that have a value and says how many do.
    const zone = cellsOf('Zona A')[columnIndexOf('Cheltuieli')]
    expect(zone).toHaveTextContent(shown('40', undefined))
    expect(zone).toHaveTextContent('2 of 3 members have data')
  })

  it('shows the server’s value for a per-inhabitant group, not the sum of its members', () => {
    const serverValue: FinancialMapGroupValue = {
      groupWorkspaceId: 'ws', groupId: 'g-a', sourceSeriesId: 'expenses', memberTerritoryCodes: ['1001', '1002', '1003'], value: '12.5', unit: 'RON/capita', missingYears: [],
    }
    renderTable({
      series: [{ id: 'expenses', label: 'Cheltuieli pe locuitor', unit: 'RON/capita', definition: execution('expenses', 'per_capita') }],
      unfiltered: new Map([['expenses', new Map([['1001', '100'], ['1002', '300']])]]),
      groupValuesBySeriesId: new Map([['expenses', new Map([['g-a', serverValue]])]]),
      groupAggregates: new Map([['g-a', { value: '12.5', membersWithValue: 2, memberCount: 3, status: 'partial' }]]),
    })
    fireEvent.click(screen.getByRole('radio', { name: 'Groups' }))
    const cell = cellsOf('Zona A')[columnIndexOf('Cheltuieli pe locuitor')]
    expect(cell).toHaveTextContent(shown('12.5', 'RON/capita'))
    expect(cell).not.toHaveTextContent(shown('400', 'RON/capita'))
    expect(cell).toHaveTextContent('2 of 3 members have data')
  })

  it('gives the reason, not no data, for a group the server has no value for', () => {
    const noValue: FinancialMapGroupValue = {
      groupWorkspaceId: 'ws', groupId: 'g-a', sourceSeriesId: 'expenses', memberTerritoryCodes: ['1001', '1002', '1003'], value: null, unit: 'RON/capita', missingYears: [],
      unavailableReason: 'normalization_unavailable',
    }
    renderTable({
      series: [{ id: 'expenses', label: 'Cheltuieli pe locuitor', unit: 'RON/capita', definition: execution('expenses', 'per_capita') }],
      unfiltered: new Map([['expenses', new Map([['1001', '100'], ['1002', '300']])]]),
      groupValuesBySeriesId: new Map([['expenses', new Map([['g-a', noValue]])]]),
      groupAggregates: new Map([['g-a', { value: undefined, membersWithValue: 2, memberCount: 3, status: 'empty', unavailableReason: 'normalization_unavailable' }]]),
    })
    const cell = cellsOf('Zona A')[columnIndexOf('Cheltuieli pe locuitor')]
    expect(cell).toHaveTextContent('cannot be calculated per inhabitant')
    expect(cell).toHaveTextContent('2 of 3 members have data')
    expect(cell).not.toHaveTextContent(NO_DATA)
  })

  it('reads a member’s own value of a grouped series’ source even when the source is not shown', () => {
    const grouped = MapSupportedSeriesSchema.parse({ type: 'map-grouped-value-series', id: 'zone', sourceSeriesId: 'src', groupWorkspaceId: 'ws', enabled: true, aggregation: 'sum' })
    const unfiltered: MapSeriesVectorCache = new Map([['zone', new Map([['g-a', '40']])], ['src', new Map([['1001', '10'], ['1002', '30']])]])
    renderTable({
      series: [{ id: 'zone', label: 'Pe zonă', definition: grouped }],
      unfiltered,
      // The source is not an enabled series, so the map's (filtered) values do not carry it.
      filtered: new Map([['zone', new Map([['g-a', '40']])]]),
      model: { activeSeriesDomain: 'group' },
    })
    expect(cellsOf('Comuna Alba')[columnIndexOf('Pe zonă')]).toHaveTextContent('10')
    expect(cellsOf('Comuna Bârsa')[columnIndexOf('Pe zonă')]).toHaveTextContent('30')
    expect(cellsOf('Comuna Alba')[columnIndexOf('Pe zonă')]).not.toHaveTextContent(EXCLUDED)
    fireEvent.click(screen.getByRole('radio', { name: 'UATs' }))
    expect(cellsOf('Comuna Alba')[columnIndexOf('Pe zonă')]).toHaveTextContent('10')
  })

  it.each(['Groups with UATs', 'UATs'])('keeps the members of a group whose total is missing, their source not shown (%s)', (rows) => {
    const grouped = MapSupportedSeriesSchema.parse({ type: 'map-grouped-value-series', id: 'zone', sourceSeriesId: 'src', groupWorkspaceId: 'ws', enabled: true, aggregation: 'sum' })
    const missing: MapSeriesVectorCache = new Map([['zone', new Map([['g-a', undefined]])]])
    renderTable({
      series: [{ id: 'zone', label: 'Pe zonă', definition: grouped }],
      unfiltered: new Map([...missing, ['src', new Map([['1001', '10'], ['1002', '30']])]]),
      filtered: missing,
      model: { activeSeriesDomain: 'group' },
    })
    fireEvent.click(screen.getByRole('radio', { name: rows }))
    expect(cellsOf('Comuna Alba')[columnIndexOf('Pe zonă')]).toHaveTextContent('10')
    expect(cellsOf('Comuna Bârsa')[columnIndexOf('Pe zonă')]).toHaveTextContent('30')
  })

  it('says a group of a series that cannot be added up cannot be added up', () => {
    const percent = MapSupportedSeriesSchema.parse({ ...createDefaultAdvancedMapAnalyticsSeries('ins-series'), id: 'rate', unit: '%', groupWorkspaceId: 'ws' })
    renderTable({
      series: [{ id: 'rate', label: 'Rata', unit: '%', definition: percent }],
      unfiltered: new Map([['rate', new Map([['1001', '10'], ['1002', '20']])]]),
      groupAggregates: new Map([['g-a', { value: undefined, membersWithValue: 2, memberCount: 3, status: 'not_additive' }]]),
    })
    const cell = cellsOf('Zona A')[columnIndexOf('Rata')]
    expect(cell).toHaveTextContent('cannot be added up')
    expect(cell).not.toHaveTextContent(NO_DATA)
  })

  it('keeps a UAT the map’s value filters remove, with its value and the marker', () => {
    renderTable({
      workspace: null,
      unfiltered: new Map([['expenses', new Map([['1001', '10'], ['1002', '30']])]]),
      filtered: new Map([['expenses', new Map([['1001', '10']])]]),
      series: [{ id: 'expenses', label: 'Cheltuieli', definition: execution('expenses') }],
    })
    const removed = cellsOf('Comuna Bârsa')[columnIndexOf('Cheltuieli')]
    expect(removed).toHaveTextContent(shown('30', undefined))
    expect(removed).toHaveTextContent(EXCLUDED)
    expect(cellsOf('Comuna Alba')[columnIndexOf('Cheltuieli')]).not.toHaveTextContent(EXCLUDED)
  })

  it('marks a group the map’s value filters remove', () => {
    renderTable({ groupAggregates: new Map([['g-a', { value: '40', membersWithValue: 2, memberCount: 3, status: 'partial', filtered: true }]]) })
    expect(cellsOf('Zona A')[columnIndexOf('Cheltuieli')]).toHaveTextContent(EXCLUDED)
  })

  it('never shows a group series’ value as a UAT’s own', () => {
    const grouped = MapSupportedSeriesSchema.parse({ type: 'map-grouped-value-series', id: 'zone', sourceSeriesId: 'src', groupWorkspaceId: 'ws', enabled: true, aggregation: 'sum' })
    renderTable({
      series: [{ id: 'zone', label: 'Pe zonă', definition: grouped }],
      unfiltered: new Map([['zone', new Map([['g-a', '40']])], ['src', new Map([['1001', '10'], ['1002', '30']])]]),
      model: { activeSeriesDomain: 'group' },
    })
    expect(cellsOf('Zona A')[columnIndexOf('Pe zonă')]).toHaveTextContent('40')
    fireEvent.click(screen.getByRole('radio', { name: 'UATs' }))
    expect(screen.queryByText('40')).not.toBeInTheDocument()
  })
})

describe('MapViewerTable: a series of no group set in the group views (lead decision 10)', () => {
  /** A UAT series saved with no group set: the map colours UATs, the group rows still total it by the shared rule. */
  function ofNoSet(id: string): MapSupportedSeries {
    const { groupWorkspaceId: _set, ...series } = execution(id) as MapSupportedSeries & { groupWorkspaceId?: string }
    return series as MapSupportedSeries
  }
  const percent = MapSupportedSeriesSchema.parse({ ...createDefaultAdvancedMapAnalyticsSeries('ins-series'), id: 'rate', unit: '%' })
  const series = [
    { id: 'expenses', label: 'Cheltuieli', definition: ofNoSet('expenses') },
    { id: 'rate', label: 'Rata', unit: '%', definition: percent },
  ]
  const values: MapSeriesVectorCache = new Map([
    [
      'expenses',
      new Map([
        ['1001', '10'],
        ['1002', '30'],
      ]),
    ],
    // Zona B's one member has a rate and no expenses: its row stays, with an empty total for the expenses.
    [
      'rate',
      new Map([
        ['1001', '10'],
        ['1002', '20'],
        ['1004', '5'],
      ]),
    ],
  ])

  /** The model's own group totals for the active series, as `useMapViewerData` makes them. */
  function modelAggregates(activeId: string) {
    const active = series.find((entry) => entry.id === activeId)!
    return buildGroupAggregates({
      workspace: WORKSPACE,
      activeSeries: active.definition,
      seriesById: new Map(series.map((entry) => [entry.id, entry.definition])),
      domainsBySeriesId: new Map(series.map((entry) => [entry.id, { type: 'uat' as const }])),
      unfilteredValuesBySeriesId: values,
      unitsBySeriesId: new Map(series.map((entry) => [entry.id, entry.unit])),
      groupValuesBySeriesId: new Map(),
    })
  }

  it.each([
    ['active', ['expenses', 'rate']],
    ['not active', ['rate', 'expenses']],
  ] as const)('totals the group by the shared rule when the series is %s: partial, empty and not additive', (_position, order) => {
    const ordered = order.map((id) => series.find((entry) => entry.id === id)!)
    renderTable({ series: ordered, unfiltered: values, groupAggregates: modelAggregates(order[0]) })
    fireEvent.click(screen.getByRole('radio', { name: 'Groups' }))
    // Partial: two of three members have a value; their sum, with the count.
    const partial = cellsOf('Zona A')[columnIndexOf('Cheltuieli')]
    expect(partial).toHaveTextContent(shown('40', undefined))
    expect(partial).toHaveTextContent('2 of 3 members have data')
    // Not additive: a percentage is never summed.
    const rate = cellsOf('Zona A')[columnIndexOf('Rata')]
    expect(rate).toHaveTextContent('cannot be added up')
    expect(rate).not.toHaveTextContent(shown('30', '%'))
    // Empty: Zona B's one member has no value: no data, never 0. As the active series, the editor's rows leave the
    // group out (it has nothing to show); the model's total, which the map and the details read, says empty.
    expect(modelAggregates('expenses').get('g-b')).toMatchObject({ status: 'empty', membersWithValue: 0, memberCount: 1 })
    if (order[0] === 'expenses') expect(screen.queryByRole('rowheader', { name: /^Zona B/ })).toBeNull()
    else expect(cellsOf('Zona B')[columnIndexOf('Cheltuieli')]?.textContent).toBe(`${NO_DATA}0 of 1 members have data`)
  })

  it("filters by the UATs' own colours, member by member, when the active series colours UATs under a group set (Astra 6)", () => {
    // The map colours UATs by SIRUTA (the series belongs to no set): Alba is low, Bârsa high; groups have no colour.
    const bins: MapViewerModel['bins'] = {
      activeBinsPreset: undefined,
      binsClassification: {
        groupsBySiruta: new Map([
          ['1001', { groupId: 'low', label: 'Mic', color: '#fee391', isNoData: false }],
          ['1002', { groupId: 'high', label: 'Mare', color: '#993404', isNoData: false }],
        ]),
        palette: [
          { groupId: 'low', label: 'Mic', color: '#fee391', isNoData: false },
          { groupId: 'high', label: 'Mare', color: '#993404', isNoData: false },
        ],
        warnings: [],
      },
      binsCanApply: true,
      activeNoDataConfig: undefined,
    }
    renderTable({ series, unfiltered: values, groupAggregates: modelAggregates('expenses'), model: { bins } })
    fireEvent.click(screen.getByRole('button', { name: 'Mic' }))
    // Zona A stays with its one low member; its high and uncoloured members, and Zona B, go.
    expect(screen.getAllByRole('rowheader').map((header) => header.textContent)).toEqual([expect.stringMatching(/^Zona A/), expect.stringMatching(/^Comuna Alba/)])
    // Groups alone: a group is kept when one of its members has the colour.
    fireEvent.click(screen.getByRole('radio', { name: 'Groups' }))
    expect(screen.getAllByRole('rowheader').map((header) => header.textContent)).toEqual([expect.stringMatching(/^Zona A/)])
  })
})

describe('MapViewerTable loading', () => {
  it('shows a skeleton and no value text while the model loads', () => {
    renderTable({ model: { status: 'loading' } })
    expect(screen.queryByRole('rowheader')).not.toBeInTheDocument()
    expect(document.body.textContent ?? '').not.toMatch(/no data/i)
    expect(screen.getByLabelText('Loading…')).toBeInTheDocument()
  })

  it('shows a skeleton while the UAT names load', () => {
    const saved = geometry.data
    geometry.data = undefined
    try {
      renderTable()
      expect(screen.queryByRole('rowheader')).not.toBeInTheDocument()
      expect(screen.queryByText(/UAT 1001/)).not.toBeInTheDocument()
    } finally {
      geometry.data = saved
    }
  })
})

describe('MapViewerTable interaction', () => {
  it('selects a group or a member with Enter and with a click', () => {
    const onSelect = vi.fn()
    renderTable({}, { onSelect })
    const group = screen.getByRole('rowheader', { name: 'Zona A' }).closest('tr')!
    expect(group).toHaveAttribute('tabindex', '0')
    fireEvent.keyDown(group, { key: 'Enter' })
    expect(onSelect).toHaveBeenLastCalledWith({ kind: 'group', groupId: 'g-a' })
    const member = screen.getByRole('rowheader', { name: /^Comuna Alba/ }).closest('tr')!
    fireEvent.keyDown(member, { key: 'Enter' })
    expect(onSelect).toHaveBeenLastCalledWith({ kind: 'uat', siruta: '1001' })
    fireEvent.click(screen.getByRole('rowheader', { name: /^Comuna Dealu/ }))
    expect(onSelect).toHaveBeenLastCalledWith({ kind: 'uat', siruta: '1004' })
  })

  it('sorts by a header, with aria-sort', () => {
    renderTable({ workspace: null })
    const active = screen.getAllByRole('columnheader')[columnIndexOf('Cheltuieli')]!
    expect(active).toHaveAttribute('aria-sort', 'descending')
    expect(screen.getAllByRole('rowheader').map((header) => header.textContent)).toEqual([expect.stringMatching(/^Comuna Bârsa/), expect.stringMatching(/^Comuna Alba/), expect.stringMatching(/^Comuna Dealu/)])
    fireEvent.click(within(active).getByRole('button'))
    expect(active).toHaveAttribute('aria-sort', 'ascending')
    expect(screen.getAllByRole('rowheader')[0]).toHaveTextContent(/^Comuna Dealu/)
    const name = screen.getAllByRole('columnheader')[0]!
    fireEvent.click(within(name).getByRole('button'))
    expect(name).toHaveAttribute('aria-sort', 'ascending')
    expect(active).toHaveAttribute('aria-sort', 'none')
    expect(screen.getAllByRole('rowheader')[0]).toHaveTextContent(/^Comuna Alba/)
  })

  it('searches UAT and group names without diacritics, on the page and from 480 px', () => {
    const { unmount } = renderTable({ workspace: null })
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'barsa' } })
    expect(screen.getAllByRole('rowheader').map((header) => header.textContent)).toEqual([expect.stringMatching(/^Comuna Bârsa/)])
    unmount()

    const groups = renderTable()
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'zona b' } })
    expect(screen.getAllByRole('rowheader').map((header) => header.textContent)).toEqual(['Zona B', expect.stringMatching(/^Comuna Dealu/)])
    groups.unmount()

    renderTable({}, { mode: 'embed', height: 479 })
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument()
  })

  it('shows the search in an embed of 480 px', () => {
    renderTable({}, { mode: 'embed', height: 480 })
    expect(screen.getByRole('searchbox')).toBeInTheDocument()
  })

  it('filters rows by colour class', () => {
    const bins: MapViewerModel['bins'] = {
      activeBinsPreset: undefined,
      binsClassification: {
        groupsBySiruta: new Map([
          ['1001', { groupId: 'low', label: 'Mic', color: '#fee391', isNoData: false }],
          ['1002', { groupId: 'high', label: 'Mare', color: '#993404', isNoData: false }],
        ]),
        palette: [
          { groupId: 'low', label: 'Mic', color: '#fee391', isNoData: false },
          { groupId: 'high', label: 'Mare', color: '#993404', isNoData: false },
        ],
        warnings: [],
      },
      binsCanApply: true,
      activeNoDataConfig: undefined,
    }
    const { unmount } = renderTable({ workspace: null, model: { bins } })
    expect(screen.getAllByRole('rowheader')).toHaveLength(3)
    fireEvent.click(screen.getByRole('button', { name: 'Mic' }))
    expect(screen.getAllByRole('rowheader').map((header) => header.textContent)).toEqual([expect.stringMatching(/^Comuna Alba/)])
    unmount()
    // A series the API refuses has no classes to choose.
    renderTable({ workspace: null, model: { bins, refusedSeriesIds: new Set(['expenses']) } })
    expect(screen.queryByRole('button', { name: 'Mic' })).toBeNull()
  })

  it('keeps its preferences out of localStorage', () => {
    const setItem = vi.spyOn(Storage.prototype, 'setItem')
    const bins: MapViewerModel['bins'] = {
      activeBinsPreset: undefined,
      binsClassification: { groupsBySiruta: new Map([['g-a', { groupId: 'low', label: 'Mic', color: '#fee391', isNoData: false }]]), palette: [{ groupId: 'low', label: 'Mic', color: '#fee391', isNoData: false }], warnings: [] },
      binsCanApply: true,
      activeNoDataConfig: undefined,
    }
    renderTable({ model: { bins } })
    fireEvent.click(within(screen.getAllByRole('columnheader')[0]!).getByRole('button'))
    fireEvent.click(screen.getByRole('radio', { name: 'Groups' }))
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'zona' } })
    fireEvent.click(screen.getByRole('button', { name: 'Mic' }))
    fireEvent.click(screen.getByRole('radio', { name: 'UATs' }))
    expect(setItem).not.toHaveBeenCalled()
  })

  it('renders the first 200 rows, then 200 more at a time, and starts again when the view changes', () => {
    const many = new Map(Array.from({ length: 250 }, (_, i) => [String(2000 + i), String(i + 1)]))
    renderTable({ workspace: null, series: [{ id: 'expenses', label: 'Cheltuieli', definition: execution('expenses') }], unfiltered: new Map([['expenses', many]]) })
    expect(screen.getAllByRole('rowheader')).toHaveLength(200)
    expect(screen.queryByRole('button', { name: /Show all/ })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Show 50 more' }))
    expect(screen.getAllByRole('rowheader')).toHaveLength(250)
    expect(screen.queryByRole('button', { name: /more$/ })).not.toBeInTheDocument()
    // A new sort is a new list: its first 200 rows again.
    fireEvent.click(within(screen.getAllByRole('columnheader')[0]!).getByRole('button'))
    expect(screen.getAllByRole('rowheader')).toHaveLength(200)
    fireEvent.click(screen.getByRole('button', { name: 'Show 50 more' }))
    expect(screen.getAllByRole('rowheader')).toHaveLength(250)
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'sat' } })
    expect(screen.getAllByRole('rowheader')).toHaveLength(200)
  })

  it('offers 200 more rows at a time when more than 200 are left', () => {
    const many = new Map(Array.from({ length: 450 }, (_, i) => [String(5000 + i), String(i + 1)]))
    renderTable({ workspace: null, series: [{ id: 'expenses', label: 'Cheltuieli', definition: execution('expenses') }], unfiltered: new Map([['expenses', many]]) })
    expect(screen.getAllByRole('rowheader')).toHaveLength(200)
    fireEvent.click(screen.getByRole('button', { name: 'Show 200 more' }))
    expect(screen.getAllByRole('rowheader')).toHaveLength(400)
    fireEvent.click(screen.getByRole('button', { name: 'Show 50 more' }))
    expect(screen.getAllByRole('rowheader')).toHaveLength(450)
  })

  it('re-renders only the rows whose selection changed', () => {
    const model = setup({ workspace: null })
    const view = (selected: MapViewerTarget | null) => <MapViewerTable model={model} mode="page" height={480} selected={selected} onSelect={vi.fn()} />
    const { rerender } = render(view(null))
    const callsFor = (name: RegExp) => vi.mocked(buildUatHover).mock.calls.filter(([input]) => name.test(input.name)).length
    const before = { alba: callsFor(/Alba/), barsa: callsFor(/Bârsa/), dealu: callsFor(/Dealu/) }
    expect(before.barsa).toBeGreaterThan(0)
    // A new selection, and a new onSelect as a parent that does not memoise it would pass.
    rerender(view({ kind: 'uat', siruta: '1001' }))
    expect(callsFor(/Alba/)).toBeGreaterThan(before.alba)
    expect(callsFor(/Bârsa/)).toBe(before.barsa)
    expect(callsFor(/Dealu/)).toBe(before.dealu)
    rerender(view({ kind: 'uat', siruta: '1004' }))
    expect(callsFor(/Bârsa/)).toBe(before.barsa)
    expect(screen.getByRole('rowheader', { name: /^Comuna Dealu/ }).closest('tr')).toHaveAttribute('aria-current', 'true')
  })

  it('marks the selected row apart from a group row', () => {
    renderTable({}, { selected: { kind: 'group', groupId: 'g-a' } })
    const selected = screen.getByRole('rowheader', { name: 'Zona A' })
    const selectedRow = selected.closest('tr')!
    expect(selectedRow).toHaveAttribute('aria-current', 'true')
    expect(selectedRow.className).toMatch(/(^|\s)bg-foreground\/10(\s|$)/)
    expect(selected.className).toMatch(/(^|\s)border-l-foreground(\s|$)/)
    expect(selectedRow.className).not.toMatch(/\bbg-accent/)
    const group = screen.getByRole('rowheader', { name: 'Zona B' })
    expect(group.closest('tr')?.className).toMatch(/(^|\s)bg-muted(\s|$)/)
    expect(group.closest('tr')?.className).not.toMatch(/bg-foreground\/10/)
    expect(group.className).not.toMatch(/border-l-foreground/)
    // The pinned name is opaque in both, so the cells scrolling under it never show through; the cells themselves scroll.
    expect(selected.className).toMatch(/(^|\s)bg-background(\s|$)/)
    expect(group.className).toMatch(/(^|\s)bg-muted(\s|$)/)
    for (const row of [selectedRow, group.closest('tr')!]) {
      for (const cell of [...row.children].slice(1)) expect(cell.className).not.toMatch(/\bsticky\b/)
    }
  })

  it('marks a selected UAT row the same way', () => {
    renderTable({}, { selected: { kind: 'uat', siruta: '1001' } })
    const selected = screen.getByRole('rowheader', { name: /^Comuna Alba/ })
    expect(selected.closest('tr')?.className).toMatch(/(^|\s)bg-foreground\/10(\s|$)/)
    expect(selected.className).toMatch(/(^|\s)border-l-foreground(\s|$)/)
    const other = screen.getByRole('rowheader', { name: /^Comuna Bârsa/ })
    expect(other.closest('tr')?.className).not.toMatch(/bg-foreground\/10/)
  })
})

describe('MapViewerTable on a phone', () => {
  it('keeps only the name in view and scrolls every series column inside the table, the active one too', () => {
    renderTable()
    const table = screen.getByRole('table')
    const scroller = table.parentElement!
    expect(scroller.className).toMatch(/\boverflow-(x-)?auto\b/)
    const headers = screen.getAllByRole('columnheader')
    // The name column: pinned at the left, above the cells scrolling under it, with a fixed width on a phone (9rem) …
    expect(headers[0]?.className).toMatch(/\bsticky\b/)
    expect(headers[0]?.className).toMatch(/\bleft-0\b/)
    expect(headers[0]?.className).toMatch(/(^|\s)z-30(\s|$)/)
    expect(headers[0]?.className).toMatch(/(^|\s)border-r(\s|$)/)
    expect(headers[0]?.className).toMatch(/(^|\s)w-36(\s|$)/)
    expect(headers[0]?.className).toMatch(/(^|\s)max-w-36(\s|$)/)
    // … and every series header sticks to the top only, under the name's header: the active one is not pinned left.
    expect(headers[1]).toHaveTextContent('Cheltuieli')
    expect(headers[2]).toHaveTextContent('Altele')
    for (const header of headers.slice(1)) {
      expect(header.className).toMatch(/(^|\s)sticky top-0(\s|$)/)
      expect(header.className).toMatch(/(^|\s)z-20(\s|$)/)
      expect(header.className).not.toMatch(/(^|\s)(sm:)?left-/)
      expect(header.className).not.toMatch(/(^|\s)z-30(\s|$)/)
    }
    for (const rowHeader of screen.getAllByRole('rowheader')) {
      expect(rowHeader.className).toMatch(/\bsticky\b/)
      expect(rowHeader.className).toMatch(/\bleft-0\b/)
      expect(rowHeader.className).toMatch(/(^|\s)z-10(\s|$)/)
      expect(rowHeader.className).toMatch(/(^|\s)border-r(\s|$)/)
      const cells = [...(rowHeader.closest('tr')?.children ?? [])]
      for (const cell of cells.slice(1)) {
        expect(cell.className).not.toMatch(/\bsticky\b/)
        expect(cell.className).not.toMatch(/(^|\s)(sm:)?left-/)
        expect(cell.className).not.toMatch(/(^|\s)z-/)
      }
    }
    // The table's root never grows past its container: the page does not scroll sideways.
    const root = scroller.closest('[data-map-viewer-table]')
    expect(root?.className).toMatch(/\bmin-w-0\b/)
    expect(root?.className).toMatch(/\bmax-w-full\b/)
    // A 16 px search field on touch, so iOS does not zoom the page.
    expect(screen.getByRole('searchbox').className).toMatch(/\btext-base\b/)
  })

  it('never caps the active column, and keeps every value on one line; only a note may wrap, at spaces', () => {
    renderTable({ filtered: new Map([['expenses', new Map([['1002', '30']])]]) })
    const headers = screen.getAllByRole('columnheader')
    const active = headers[1]!
    expect(active).toHaveTextContent('Cheltuieli')
    // The active header is as wide as any other: no phone cap on it or on its button.
    expect(active.className).not.toMatch(/max-w-/)
    expect(within(active).getByRole('button').className).toBe(within(headers[2]!).getByRole('button').className)
    for (const rowHeader of screen.getAllByRole('rowheader')) {
      for (const cell of [...(rowHeader.closest('tr')?.children ?? [])].slice(1)) {
        expect(cell.className).not.toMatch(/max-w-/)
        const content = cell.firstElementChild!
        expect(content.className).not.toMatch(/max-w-|overflow-wrap|break-|whitespace-normal/)
        // The value, a number and its unit, never breaks.
        const value = content.firstElementChild
        if (value) expect(value).toHaveClass('whitespace-nowrap')
        expect(value?.className ?? '').not.toMatch(/sm:whitespace|overflow-wrap|break-/)
      }
    }
    // Alba is removed by the map's filters: its note is in the active cell, free to wrap at its spaces only.
    const cell = [...(screen.getByRole('rowheader', { name: /^Comuna Alba/ }).closest('tr')?.children ?? [])][1]!
    const note = within(cell as HTMLElement).getByText(EXCLUDED)
    expect(note.className).not.toMatch(/whitespace-nowrap|overflow-wrap|break-/)
    expect(note.parentElement?.className).not.toMatch(/whitespace-nowrap|overflow-wrap|break-/)
    // The note adds no width of its own: it wraps into the width the value gives the column.
    expect(note).toHaveClass('self-stretch', '[contain:inline-size]')
  })

  it('limits every value column’s label to 9rem and two lines, wrapped at spaces, so the values size the column', () => {
    renderTable()
    for (const header of screen.getAllByRole('columnheader').slice(1)) {
      const button = within(header).getByRole('button')
      const label = button.firstElementChild!
      // The label takes the width the values give the column, at most 9rem, and adds none of its own.
      expect(button).toHaveClass('w-full', 'justify-end')
      expect(button.className).not.toMatch(/max-w-\[14rem\]|max-w-28/)
      expect(label).toHaveClass('max-w-[9rem]', 'flex-1', 'line-clamp-2', 'whitespace-normal', '[contain:inline-size]')
      expect(label.className).not.toMatch(/overflow-wrap|break-/)
      // The whole label on hover, when two lines cut it.
      expect(label).toHaveAttribute('title', label.textContent)
    }
  })

  it('breaks a long group name inside the name column instead of widening it', () => {
    const label = 'Asociatiadedezvoltareintercomunitarazonametropolitanaextinsa'
    renderTable({ workspace: { ...WORKSPACE, groups: [{ id: 'g-long', label, memberSirutaCodes: ['1001'] }] } })
    const name = screen.getByRole('rowheader', { name: label })
    expect(name.className).toMatch(/(^|\s)w-36(\s|$)/)
    expect(name.className).toMatch(/(^|\s)max-w-36(\s|$)/)
    // The element that holds the text: a `break-words` there would set its own overflow-wrap and keep the width.
    const text = within(name).getByText(label)
    expect(text.className).toMatch(/\[overflow-wrap:anywhere\]/)
    expect(text.className).not.toMatch(/\bbreak-words\b/)
  })
})
