import { afterEach, describe, expect, it, vi } from 'vitest'
import type { MapSeriesWarning } from '@/lib/map-series/interfaces'
import { AdvancedMapAnalyticsUrlStateSchema, createDefaultAdvancedMapAnalyticsSeries, type MapGroupWorkspace } from '@/schemas/advanced-map-analytics'
import type { SeriesConfiguration } from '@/schemas/charts'
import { fireEvent, render, screen, within } from '@/test/test-utils'
import { EMPTY_MAP_VIEWER_TABLE_DATA, type MapViewerGroupAggregate, type MapViewerModel } from '../model/map-viewer-model'
import { MapViewerDetails } from './map-viewer-details'

const NAMES: Record<string, string> = { '1001': 'Alba', '1002': 'Bârsa', '1003': 'Cetate' }
for (let i = 4; i <= 12; i += 1) NAMES[String(1000 + i)] = `Sat ${i}`

type LinkSearch = Record<string, string>
vi.mock('@tanstack/react-router', async (importOriginal) => ({
  ...await importOriginal<typeof import('@tanstack/react-router')>(),
  Link: ({ to, params, search, children, target }: Readonly<{ to: string; params: { cui: string }; search: LinkSearch | ((previous: LinkSearch) => LinkSearch); children: React.ReactNode; target: string }>) => (
    <a href={`${to.replace('$cui', params.cui)}?${new URLSearchParams(typeof search === 'function' ? search({ lang: 'en' }) : search)}`} target={target}>{children}</a>
  ),
}))

vi.mock('@/hooks/useGeoJson', () => ({
  useGeoJsonData: () => ({
    data: {
      type: 'FeatureCollection',
      features: Object.entries(NAMES).map(([natcode, name]) => ({ type: 'Feature', geometry: null, properties: { natcode, name, cui: natcode === '1001' ? 4505588 : undefined, county: 'Brașov', natLevName: 'Comuna' } })),
    },
    error: null,
  }),
}))

function workspace(members: string[]): MapGroupWorkspace {
  return { id: 'ws', key: 'ws', label: 'Zone', groups: [{ id: 'g-a', label: ' Zona A ', memberSirutaCodes: members }] }
}

const PARTIAL: MapViewerGroupAggregate = { value: '40', status: 'partial', membersWithValue: 2, memberCount: 3 }

function model(overrides: Partial<MapViewerModel> = {}): MapViewerModel {
  // Without value filters, the map's values are the unfiltered ones.
  const values = overrides.valuesBySiruta ?? new Map([['1001', '10'], ['1002', '30']])
  return {
    title: 'Harta de test',
    description: '',
    series: [{ id: 'expenses', label: 'Cheltuieli', unit: undefined, definition: {} as MapViewerModel['series'][number]['definition'] }],
    activeSeriesId: 'expenses',
    activeSeriesDomain: 'uat',
    activeGroupWorkspace: workspace(['1001', '1002', '1003']),
    valuesBySiruta: values,
    unfilteredValuesBySiruta: values,
    groupAggregates: new Map([['g-a', PARTIAL]]),
    tableData: EMPTY_MAP_VIEWER_TABLE_DATA,
    bins: { activeBinsPreset: undefined, binsClassification: { groupsBySiruta: new Map(), palette: [], warnings: [] }, binsCanApply: false, activeNoDataConfig: undefined },
    notesBySiruta: new Map(),
    warnings: [],
    status: 'ready',
    mapState: AdvancedMapAnalyticsUrlStateSchema.parse({}),
    mapViewType: 'UAT',
    ...overrides,
  }
}

function setWide(wide: boolean) {
  vi.mocked(window.matchMedia).mockImplementation((query: string) => ({
    matches: wide && query.includes('min-width: 1024px'),
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }))
}

afterEach(() => setWide(false))

it.each([true, false])('links the UAT title by CUI on wide screens and phones (wide=%s)', (wide) => {
  setWide(wide)
  render(<MapViewerDetails model={model()} selected={{ kind: 'uat', siruta: '1001' }} onClose={vi.fn()} />)
  const link = screen.getByRole('link', { name: 'Comuna Alba' })
  expect(link.getAttribute('href')).toContain('/entities/4505588')
  expect(link).toHaveAttribute('target', '_blank')
})

it('opens the institution on the year of the budget the map shows', () => {
  const series = createDefaultAdvancedMapAnalyticsSeries('line-items-aggregated-yearly') as SeriesConfiguration
  const filter = { ...series.filter, report_period: { type: 'YEAR' as const, selection: { interval: { start: '2023', end: '2023' } } } }
  const mapState = { ...AdvancedMapAnalyticsUrlStateSchema.parse({}), series: [{ ...series, id: 'expenses', filter }] }
  setWide(true)
  render(<MapViewerDetails model={model({ mapState })} selected={{ kind: 'uat', siruta: '1001' }} onClose={vi.fn()} />)
  // The English of the page it is opened from stays.
  expect(screen.getByRole('link', { name: 'Comuna Alba' })).toHaveAttribute('href', '/entities/4505588?lang=en&year=2023')
})

it('leaves a UAT without a CUI as plain text', () => {
  setWide(true)
  render(<MapViewerDetails model={model()} selected={{ kind: 'uat', siruta: '1002' }} onClose={vi.fn()} />)
  expect(screen.getByRole('heading', { name: 'Comuna Bârsa' }).querySelector('a')).toBeNull()
})

it.each([
  ['a place', { kind: 'uat', siruta: '1002' }],
  ['a group', { kind: 'group', groupId: 'g-a' }],
] as const)('calls a refused series unavailable, not without data, for %s', (_label, selected) => {
  const empty: MapViewerGroupAggregate = { value: undefined, status: 'empty', membersWithValue: 0, memberCount: 3 }
  const refused = model({ valuesBySiruta: new Map(), groupAggregates: new Map([['g-a', empty]]), refusedSeriesIds: new Set(['expenses']) })
  render(<MapViewerDetails model={refused} selected={selected} onClose={vi.fn()} />)
  const panel = screen.getByRole('dialog')
  expect(panel).toHaveTextContent('Serie indisponibilă')
  expect(panel).toHaveTextContent('Comuna Cetate')
  expect(panel).not.toHaveTextContent(/no data|have data/)
})

describe('MapViewerDetails of a group', () => {
  it('lists a member without a value as no data and says how many members have data', () => {
    render(<MapViewerDetails model={model()} selected={{ kind: 'group', groupId: 'g-a' }} onClose={vi.fn()} />)
    const panel = screen.getByRole('dialog')
    expect(within(panel).getByRole('heading', { name: 'Zona A' })).toBeInTheDocument()
    expect(within(panel).getByText('40')).toBeInTheDocument()
    expect(within(panel).getByText('2 of 3 members have data')).toBeInTheDocument()
    const members = within(panel).getByRole('list', { name: 'Members' })
    const missing = within(members).getByText('Comuna Cetate').closest('li')
    expect(missing).toHaveTextContent('no data')
    expect(within(members).getByText('Comuna Alba').closest('li')).toHaveTextContent('10')
  })

  it('under a value filter: a removed member keeps its value, marked, and the list agrees with the count', () => {
    // The filter removes Bârsa (30) from the map; the group's count and total are made before filters.
    const filtered = model({ valuesBySiruta: new Map([['1001', '10']]), unfilteredValuesBySiruta: new Map([['1001', '10'], ['1002', '30']]) })
    render(<MapViewerDetails model={filtered} selected={{ kind: 'group', groupId: 'g-a' }} onClose={vi.fn()} />)
    const panel = screen.getByRole('dialog')
    expect(within(panel).getByText('2 of 3 members have data')).toBeInTheDocument()
    const members = within(panel).getByRole('list', { name: 'Members' })
    const removed = within(members).getByText('Comuna Bârsa').closest('li')
    expect(removed).toHaveTextContent('30')
    expect(removed).toHaveTextContent("excluded by the map's filters")
    expect(within(members).getByText('Comuna Alba').closest('li')).not.toHaveTextContent('excluded')
    const withData = within(members).getAllByRole('listitem').filter((row) => !row.textContent?.includes('no data'))
    expect(withData).toHaveLength(2)
  })

  it('under a value filter: a removed UAT keeps its own value, marked', () => {
    const filtered = model({ activeGroupWorkspace: undefined, valuesBySiruta: new Map(), unfilteredValuesBySiruta: new Map([['1002', '30']]) })
    render(<MapViewerDetails model={filtered} selected={{ kind: 'uat', siruta: '1002' }} onClose={vi.fn()} />)
    const panel = screen.getByRole('dialog')
    expect(within(panel).getByText('30')).toBeInTheDocument()
    expect(within(panel).getByText("excluded by the map's filters")).toBeInTheDocument()
    expect(within(panel).queryByText('no data')).not.toBeInTheDocument()
  })

  it('names the members of a group series without giving them the group’s value', () => {
    // A group series' value is copied onto its members.
    const valuesBySiruta = new Map([['1001', '40'], ['1002', '40'], ['1003', '40']])
    render(<MapViewerDetails model={model({ activeSeriesDomain: 'group', valuesBySiruta })} selected={{ kind: 'group', groupId: 'g-a' }} onClose={vi.fn()} />)
    const members = within(screen.getByRole('dialog')).getByRole('list', { name: 'Members' })
    expect(within(members).getAllByRole('listitem')).toHaveLength(3)
    expect(within(members).queryByText('40')).not.toBeInTheDocument()
  })

  it('takes a search box and a scrolled list above 8 members', () => {
    const many = Object.keys(NAMES)
    expect(many.length).toBeGreaterThan(8)
    render(<MapViewerDetails model={model({ activeGroupWorkspace: workspace(many) })} selected={{ kind: 'group', groupId: 'g-a' }} onClose={vi.fn()} />)
    const search = screen.getByRole('searchbox', { name: 'Search members' })
    const members = screen.getByRole('list', { name: 'Members' })
    expect(members.parentElement?.className).toContain('overflow-y-auto')
    expect(within(members).getAllByRole('listitem')).toHaveLength(many.length)
    fireEvent.change(search, { target: { value: 'barsa' } })
    expect(within(members).getAllByRole('listitem')).toHaveLength(1)
    expect(within(members).getByText('Comuna Bârsa')).toBeInTheDocument()
  })

  it('has no search box with 8 members or fewer', () => {
    render(<MapViewerDetails model={model()} selected={{ kind: 'group', groupId: 'g-a' }} onClose={vi.fn()} />)
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument()
  })
})

describe('MapViewerDetails of a UAT', () => {
  it('UAT series: the UAT’s own value, then its group with the group’s value, count and members', () => {
    render(<MapViewerDetails model={model()} selected={{ kind: 'uat', siruta: '1001' }} onClose={vi.fn()} />)
    const panel = screen.getByRole('dialog')
    expect(within(panel).getByRole('heading', { name: 'Comuna Alba' })).toBeInTheDocument()
    expect(within(panel).getByText('Brașov')).toBeInTheDocument()
    const group = within(panel).getByRole('region', { name: 'Zona A' })
    expect(within(group).getByText('40')).toBeInTheDocument()
    expect(within(group).getByText('2 of 3 members have data')).toBeInTheDocument()
    expect(within(within(group).getByRole('list', { name: 'Members' })).getAllByRole('listitem')).toHaveLength(3)
  })

  it('shows the uploaded note and keeps the UAT’s warnings behind one marker', () => {
    const warnings: MapSeriesWarning[] = [
      { type: 'server_note', message: 'No population for this UAT.', seriesId: 'expenses', sirutaCode: '1001' },
      { type: 'server_note', message: 'No population elsewhere.', seriesId: 'expenses', sirutaCode: '9999' },
    ]
    const notesBySiruta = new Map([['1001', { type: 'text' as const, value: { text: 'Școala nouă a fost deschisă.' } }]])
    render(<MapViewerDetails model={model({ activeGroupWorkspace: undefined, warnings, notesBySiruta })} selected={{ kind: 'uat', siruta: '1001' }} onClose={vi.fn()} />)
    const panel = screen.getByRole('dialog')
    expect(within(panel).getByText('Școala nouă a fost deschisă.')).toBeInTheDocument()
    const marker = within(panel).getByRole('button', { name: /Notes/ })
    expect(marker).toHaveTextContent('1')
    expect(screen.queryByText('No population for this UAT.')).not.toBeInTheDocument()
    fireEvent.click(marker)
    expect(screen.getByText('No population for this UAT.')).toBeInTheDocument()
    expect(screen.queryByText('No population elsewhere.')).not.toBeInTheDocument()
  })
})

describe('MapViewerDetails placement', () => {
  it('opens as a side panel at 1024 px and wider', () => {
    setWide(true)
    render(<MapViewerDetails model={model()} selected={{ kind: 'group', groupId: 'g-a' }} onClose={vi.fn()} />)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByRole('complementary', { name: 'Zona A' })).toBeInTheDocument()
  })

  it('closes from its close button', () => {
    const onClose = vi.fn()
    setWide(true)
    render(<MapViewerDetails model={model()} selected={{ kind: 'group', groupId: 'g-a' }} onClose={onClose} />)
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(onClose).toHaveBeenCalled()
  })

  it('shows nothing for a selection the model does not hold, or while it loads', () => {
    const { rerender } = render(<MapViewerDetails model={model()} selected={{ kind: 'group', groupId: 'g-gone' }} onClose={vi.fn()} />)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    rerender(<MapViewerDetails model={model({ status: 'loading' })} selected={{ kind: 'group', groupId: 'g-a' }} onClose={vi.fn()} />)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})

describe('MapViewerDetails caveats of a grouped series', () => {
  it('counts the warnings of the series it is made from', () => {
    const warnings: MapSeriesWarning[] = [{ type: 'server_note', message: 'No population for Alba.', seriesId: 'source', sirutaCode: '1001' }]
    const mapState = AdvancedMapAnalyticsUrlStateSchema.parse({
      series: [
        { type: 'uploaded-map-dataset', id: 'source', datasetPublicId: '00000000-0000-4000-8000-000000000000' },
        { type: 'map-grouped-value-series', id: 'expenses', sourceSeriesId: 'source', groupWorkspaceId: 'ws' },
      ],
    })
    const definition = mapState.series[1]!
    render(
      <MapViewerDetails
        model={model({ warnings, mapState, activeSeriesDomain: 'group', series: [{ id: 'expenses', label: 'Grupat', unit: undefined, definition }] })}
        selected={{ kind: 'group', groupId: 'g-a' }}
        onClose={vi.fn()}
      />,
    )
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: /Notes/ }))
    expect(screen.getByText('No population for Alba.')).toBeInTheDocument()
  })
})

describe('MapViewerDetails as an overlay', () => {
  function Frame({ selected }: { readonly selected: boolean }) {
    return (
      <div data-testid="frame" className="relative w-full">
        <div data-testid="map" className="h-full w-full" />
        <MapViewerDetails model={model()} selected={selected ? { kind: 'group', groupId: 'g-a' } : null} onClose={vi.fn()} placement="overlay" />
      </div>
    )
  }

  it('floats inside the map frame and leaves the map the frame’s whole width', () => {
    setWide(true)
    const { rerender } = render(<Frame selected={false} />)
    const frame = screen.getByTestId('frame')
    const map = screen.getByTestId('map')
    const before = { frame: frame.className, map: map.className, children: frame.children.length }
    expect(before.children).toBe(1)

    rerender(<Frame selected />)
    const card = within(frame).getByRole('complementary', { name: 'Zona A' })
    // Out of the flow, so it takes no width from the map; nothing about the frame or the map changes.
    expect(card).toHaveClass('absolute', 'right-3', 'top-3')
    expect(card).not.toHaveClass('w-80', 'border-l')
    expect(frame.className).toBe(before.frame)
    expect(map.className).toBe(before.map)
    expect(frame.firstElementChild).toBe(map)
    expect([...frame.children].filter((child) => child !== map).every((child) => child.classList.contains('absolute'))).toBe(true)
  })

  it('is the bottom sheet below 1024 px, as the panel is', () => {
    setWide(false)
    render(<Frame selected />)
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument()
  })
})
