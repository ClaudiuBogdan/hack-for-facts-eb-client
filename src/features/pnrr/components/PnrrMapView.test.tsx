import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import type { PnrrProject } from '@/schemas/pnrr'
import type { usePnrrFilterState } from '../hooks/usePnrrFilterState'
import { FIXTURE_EXCHANGE_RATES } from '../lib/pnrr-api-snapshot.fixture'
import { PnrrCurrencyProvider } from '../lib/PnrrCurrencyProvider'
import { PnrrMapPreview } from './PnrrMapPreview'
import { PnrrMapView } from './PnrrMapView'
import type { PnrrWorkerMapModel } from '../workers/pnrr-worker-types'

// The „Verifică entitatea" box reads the CUI's kind; it has its own test (PnrrEntityShortcutLinks.test.tsx).
vi.mock('./PnrrEntityShortcutLinks', () => ({ PnrrEntityShortcutLinks: () => null }))

const mockState = vi.hoisted(() => ({
  geoJsonData: undefined as unknown,
  interactiveMapProps: [] as unknown[],
  mapModel: undefined as PnrrWorkerMapModel | undefined,
  projectDetail: undefined as PnrrProject | undefined,
}))

vi.mock('@/hooks/useGeoJson', () => ({
  useGeoJsonData: () => ({ data: mockState.geoJsonData, isPending: false }),
}))

vi.mock('@/components/maps/InteractiveMap', () => ({
  InteractiveMap: (props: unknown) => {
    mockState.interactiveMapProps.push(props)
    return <div data-testid="interactive-map" />
  },
}))

vi.mock('@tanstack/react-router', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@tanstack/react-router')>()
  return {
    ...actual,
    Link: ({ children }: { children: ReactNode }) => (
      <a href="/pnrr/proiecte/test">{children}</a>
    ),
  }
})

vi.mock('../hooks/usePnrrData', () => ({
  usePnrrMapModel: () => ({
    data: mockState.mapModel
      ? { mapModel: mockState.mapModel }
      : undefined,
  }),
  usePnrrProjectDetail: (projectId: string | null | undefined) => ({
    data: mockState.projectDetail && projectId
      ? { project: mockState.projectDetail }
      : undefined,
  }),
}))

const PROJECT: PnrrProject = {
  id: 'project-1',
  engagementId: 'engagement-1',
  title: 'Test Project',
  beneficiary: 'COMUNA ION ROATA',
  cui: '12345678',
  county: 'Ialomița',
  locality: 'Ion Roată',
  fundingSource: 'grant',
  listedFundingRon: 100_000,
  techProgress: 50,
  finProgress: 40,
  status: 'mid-progress',
  componentCode: 'C4',
  measureCode: 'I3',
  measureFullCode: 'C4-I3',
  cri: 'MTI',
  comparisons: [],
  isReform: false,
  entityType: 'public',
  beneficiaryType: 'uat',
  sirutaCode: '123',
}

const UAT_GEOJSON = {
  type: 'FeatureCollection',
  features: [
    {
      type: 'Feature',
      properties: {
        natcode: '123',
        name: 'Ion Roată',
        county: 'Ialomița',
      },
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [26.6, 44.6],
            [26.7, 44.6],
            [26.7, 44.7],
            [26.6, 44.7],
            [26.6, 44.6],
          ],
        ],
      },
    },
  ],
}

function makeMapModel(
  overrides: Partial<PnrrWorkerMapModel> = {},
): PnrrWorkerMapModel {
  return {
    seriesId: 'total-value',
    granularity: 'county',
    series: {
      id: 'total-value',
      data: [
        {
          county_code: 'IL',
          county_name: 'Ialomița',
          county_population: 250_000,
          amount: 100_000,
          total_amount: 100_000,
          per_capita_amount: 0.4,
          county_entity: { cui: '', name: 'Ialomița' },
        },
      ],
      min: 100_000,
      max: 100_000,
    },
    nationalCount: 0,
    unmappedCount: 0,
    uatProjectCount: 1,
    selectedUat: null,
    selectedCountyProjects: [PROJECT],
    selectedUatProjects: [],
    ...overrides,
  }
}

const WIDE_UAT_GEOJSON = {
  type: 'FeatureCollection',
  features: [
    {
      type: 'Feature',
      properties: {
        natcode: '123',
        name: 'Ion Roată',
        county: 'Ialomița',
      },
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [20.2, 43.7],
            [20.3, 43.7],
            [20.3, 43.8],
            [20.2, 43.8],
            [20.2, 43.7],
          ],
        ],
      },
    },
    {
      type: 'Feature',
      properties: {
        natcode: '456',
        name: 'Botoșani',
        county: 'Botoșani',
      },
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [29.6, 48.1],
            [29.7, 48.1],
            [29.7, 48.2],
            [29.6, 48.2],
            [29.6, 48.1],
          ],
        ],
      },
    },
  ],
}

function makeFilterState(
  overrides: Partial<ReturnType<typeof usePnrrFilterState>> = {},
): ReturnType<typeof usePnrrFilterState> {
  return {
    search: {
      view: 'map',
      page: 1,
      pageSize: 25,
      sortBy: 'value',
      sortOrder: 'desc',
      beneficiarySortBy: 'value',
      beneficiarySortOrder: 'desc',
      beneficiaryPage: 1,
      excludeMicro: false,
      granularity: 'county',
      includeNational: false,
    },
    setView: vi.fn(),
    showBeneficiaryProjects: vi.fn(),
    showUatView: vi.fn(),
    setSearch: vi.fn(),
    setBeneficiarySearch: vi.fn(),
    setBeneficiaryCui: vi.fn(),
    setUatFilter: vi.fn(),
    setUatFilters: vi.fn(),
    setComponents: vi.fn(),
    setCounties: vi.fn(),
    setFundingSources: vi.fn(),
    setMeasures: vi.fn(),
    setCris: vi.fn(),
    setProgressCategories: vi.fn(),
    setExcludeMicro: vi.fn(),
    setComparisons: vi.fn(),
    setGranularity: vi.fn(),
    setEntityTypes: vi.fn(),
    setBeneficiaryTypes: vi.fn(),
    setIncludeNational: vi.fn(),
    setSorting: vi.fn(),
    setBeneficiarySorting: vi.fn(),
    setCurrency: vi.fn(),
    setPagination: vi.fn(),
    setBeneficiaryPagination: vi.fn(),
    setMapView: vi.fn(),
    openProjectPanel: vi.fn(),
    openBeneficiaryPanel: vi.fn(),
    openMapCountyPanel: vi.fn(),
    openMapUatPanel: vi.fn(),
    closePanel: vi.fn(),
    closeProjectPanel: vi.fn(),
    clearFilters: vi.fn(),
    ...overrides,
  }
}

describe('PnrrMapView', () => {
  beforeEach(() => {
    mockState.geoJsonData = undefined
    mockState.interactiveMapProps = []
    mockState.mapModel = undefined
    mockState.projectDetail = undefined
  })

  it('opens the county panel from URL panel state', () => {
    render(
      <PnrrMapView
        model={makeMapModel()}
        filterState={makeFilterState({
          search: {
            ...makeFilterState().search,
            panel: 'map-county',
            panelCountyCode: 'IL',
          },
        })}
      />,
    )

    expect(screen.getByText('Ialomița')).toBeInTheDocument()
    expect(screen.getAllByText(/1 project/).length).toBeGreaterThan(0)
  })

  it('uses aggregate county stats when the selected project rows are capped', () => {
    render(
      <PnrrMapView
        model={makeMapModel({
          selectedCountySummary: {
            projectCount: 241,
            totalValue: 5_000_000,
            comparedProjectCount: 12,
            topBeneficiaries: [{ key: 'b', name: 'JUDEȚUL IALOMIȚA', cui: '4231776', count: 30, value: 900_000 }],
            components: [],
            comparisonCounts: { 'low-after-end': 9, 'paid-at-zero': 3, 'over-100-paid': 0, 'paid-far-ahead': 0 },
            countyCouncil: null,
          },
          selectedCountyProjects: Array.from({ length: 6 }, (_, index) => ({
            ...PROJECT,
            id: `project-${index}`,
            engagementId: `engagement-${index}`,
            title: `Project ${index}`,
          })),
        })}
        filterState={makeFilterState({
          search: {
            ...makeFilterState().search,
            panel: 'map-county',
            panelCountyCode: 'IL',
          },
        })}
      />,
    )

    expect(screen.getAllByText(/241 projects/).length).toBeGreaterThan(0)
    expect(screen.getByText('241')).toBeInTheDocument()
    expect(screen.getByText('Worth checking').parentElement).toHaveTextContent('Worth checking12')
    expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual(expect.arrayContaining(['Under 30% done, after the end date9', 'Payments at 0% done3']))
    expect(screen.queryByText('Over 100% paid')).not.toBeInTheDocument()
    // Five of the rows are shown, and the line above them says so without a button that a county does not have.
    expect(screen.getAllByText(/^Project \d$/).map((title) => title.textContent)).toEqual(['Project 0', 'Project 1', 'Project 2', 'Project 3', 'Project 4'])
    expect(screen.getByText('Showing the 5 largest of 241 projects.')).toBeInTheDocument()
    // The beneficiaries are the summary's, not the rows'.
    expect(screen.getByText('JUDEȚUL IALOMIȚA')).toBeInTheDocument()
  })

  it('opens the UAT panel from URL panel state', () => {
    render(
      <PnrrMapView
        model={makeMapModel({
          granularity: 'uat',
          series: {
            id: 'total-value',
            data: [
              {
                uat_id: '123',
                uat_code: '123',
                siruta_code: '123',
                uat_name: 'Ion Roată',
                county_code: 'IL',
                county_name: 'Ialomița',
                population: 1_000,
                amount: 100_000,
                total_amount: 100_000,
                per_capita_amount: 100,
              },
            ],
            min: 100_000,
            max: 100_000,
          },
          selectedUat: {
            name: 'Ion Roată',
            county: 'Ialomița',
            natcode: '123',
          },
          selectedCountyProjects: [],
          selectedUatProjects: [PROJECT],
        })}
        filterState={makeFilterState({
          search: {
            ...makeFilterState().search,
            granularity: 'uat',
            panel: 'map-uat',
            panelUatSiruta: '123',
          },
        })}
      />,
    )

    expect(screen.getAllByText('Ion Roată').length).toBeGreaterThan(0)
    expect(screen.getByText(/Ialomița · 1 project/)).toBeInTheDocument()
  })

  it('keeps the map panel visible with a nested project drawer', () => {
    mockState.projectDetail = PROJECT
    render(
      <PnrrMapView
        model={makeMapModel({
          granularity: 'uat',
          selectedUat: {
            name: 'Ion Roată',
            county: 'Ialomița',
            natcode: '123',
          },
          selectedCountyProjects: [],
          selectedUatProjects: [PROJECT],
        })}
        filterState={makeFilterState({
          search: {
            ...makeFilterState().search,
            granularity: 'uat',
            panel: 'map-uat',
            panelUatSiruta: '123',
            panelProjectId: 'engagement:engagement-1',
          },
        })}
      />,
    )

    expect(screen.getAllByText('Ion Roată').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Test Project')).toHaveLength(2)
  })

  it.each([
    ['EUR', FIXTURE_EXCHANGE_RATES, 20_000, 'EUR'],
    ['RON', FIXTURE_EXCHANGE_RATES, 100_000, 'RON'],
    ['EUR', null, 100_000, 'RON'],
  ] as const)('labels both maps with the converted amount and its own unit (%s)', async (currency, rates, amount, unit) => {
    mockState.geoJsonData = UAT_GEOJSON
    const point = {
      uat_id: '123',
      uat_code: '123',
      siruta_code: '123',
      uat_name: 'Ion Roată',
      county_code: 'IL',
      county_name: 'Ialomița',
      population: 1_000,
      amount: 100_000,
      total_amount: 100_000,
      per_capita_amount: 100,
    }
    const model = makeMapModel({
      granularity: 'uat',
      series: { id: 'total-value', data: [point], min: 100_000, max: 100_000 },
    })
    const filterState = makeFilterState({ search: { ...makeFilterState().search, granularity: 'uat' } })

    for (const Map of [PnrrMapView, PnrrMapPreview]) {
      mockState.interactiveMapProps = []
      const { unmount } = render(
        <PnrrCurrencyProvider currency={currency} rates={rates}>
          <Map model={model} filterState={filterState} />
        </PnrrCurrencyProvider>,
      )
      await waitFor(() => expect(mockState.interactiveMapProps).not.toHaveLength(0))
      const props = mockState.interactiveMapProps[mockState.interactiveMapProps.length - 1] as {
        readonly activeSeriesUnit: string
        readonly activeSeriesValuesBySirutaCode: ReadonlyMap<string, number>
        readonly labelMode: string
      }
      // The map writes these values only in this mode; its default one prints the source amounts.
      expect(props.labelMode).toBe('active-series')
      expect(props.activeSeriesValuesBySirutaCode.get('123')).toBe(amount)
      expect(props.activeSeriesUnit).toBe(unit)
      unmount()
    }
  })

  it.each([
    ['county', { year: 2026, sectorsYear: null }, 'Population by home address on 1 January 2026 (INS).'],
    ['uat', { year: 2026, sectorsYear: 2025 }, "Population by home address on 1 January 2026 (INS); Bucharest's sectors: 2025."],
    ['uat', { year: 2027, sectorsYear: null }, 'Population by home address on 1 January 2027 (INS).'],
  ] as const)('names the population under the legend of the per-resident map only (%s)', (granularity, populationYears, line) => {
    const filterState = makeFilterState({ search: { ...makeFilterState().search, granularity } })
    const { series } = makeMapModel()
    mockState.mapModel = makeMapModel({ granularity, seriesId: 'per-capita', series, populationYears })
    const { rerender } = render(<PnrrMapView model={makeMapModel({ granularity })} filterState={filterState} />)
    fireEvent.click(screen.getByRole('button', { name: 'Per capita' }))
    expect(screen.getByText(line)).toBeInTheDocument()

    mockState.mapModel = makeMapModel({ granularity })
    fireEvent.click(screen.getByRole('button', { name: 'Listed EU funding' }))
    rerender(<PnrrMapView model={makeMapModel({ granularity })} filterState={filterState} />)
    expect(screen.queryByText(/Population by home address/)).not.toBeInTheDocument()
  })

  it.each([
    [31.4, { IL: 58.6 }, 'at least 31% grants · 59% with no published split'],
    [31.4, {}, '31% grants'],
  ])('says that the grant share is a minimum only where money has no published split (%s)', async (amount, unknownShares, value) => {
    mockState.geoJsonData = UAT_GEOJSON
    const [county] = makeMapModel().series.data
    mockState.mapModel = makeMapModel({
      seriesId: 'grant-share',
      series: { id: 'grant-share', data: [{ ...county, amount }] as never, min: amount, max: amount, unknownShares },
    })
    render(<PnrrMapView model={makeMapModel()} filterState={makeFilterState()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Grants (minimum)' }))

    await waitFor(() => expect(mockState.interactiveMapProps).not.toHaveLength(0))
    const props = mockState.interactiveMapProps[mockState.interactiveMapProps.length - 1] as {
      readonly getTooltipContent: (context: { properties: { mnemonic: string; name: string } }) => string
    }
    expect(props.getTooltipContent({ properties: { mnemonic: 'IL', name: 'Ialomița' } })).toContain(`>${value}<`)
  })

  it('passes the selected project-count series to map labels', async () => {
    mockState.geoJsonData = UAT_GEOJSON
    mockState.mapModel = makeMapModel({
      seriesId: 'project-count',
      granularity: 'uat',
      series: {
        id: 'project-count',
        data: [
          {
            uat_id: '123',
            uat_code: '123',
            siruta_code: '123',
            uat_name: 'Ion Roată',
            county_code: 'IL',
            county_name: 'Ialomița',
            population: 1_000,
            amount: 1,
            total_amount: 100_000,
            per_capita_amount: 100,
          },
        ],
        min: 1,
        max: 1,
      },
      selectedCountyProjects: [],
      selectedUatProjects: [PROJECT],
    })

    render(
      <PnrrMapView
        model={makeMapModel({
          granularity: 'uat',
          series: {
            id: 'total-value',
            data: [
              {
                uat_id: '123',
                uat_code: '123',
                siruta_code: '123',
                uat_name: 'Ion Roată',
                county_code: 'IL',
                county_name: 'Ialomița',
                population: 1_000,
                amount: 100_000,
                total_amount: 100_000,
                per_capita_amount: 100,
              },
            ],
            min: 100_000,
            max: 100_000,
          },
        })}
        filterState={makeFilterState({
          search: {
            ...makeFilterState().search,
            granularity: 'uat',
          },
        })}
      />,
    )

    await screen.findByTestId('interactive-map')
    fireEvent.click(screen.getByRole('button', { name: 'Project count' }))

    await waitFor(() => {
      const props = mockState.interactiveMapProps[
        mockState.interactiveMapProps.length - 1
      ] as {
        labelMode?: string
        activeSeriesUnit?: string
        activeSeriesValuesBySirutaCode?: Map<string, number | undefined>
      }

      expect(props.labelMode).toBe('active-series')
      expect(props.activeSeriesUnit).toBe('projects')
      expect(props.activeSeriesValuesBySirutaCode?.get('123')).toBe(1)
    })
  })

  it('honors URL viewport and allows zooming farther out in map view', async () => {
    mockState.geoJsonData = WIDE_UAT_GEOJSON

    render(
      <PnrrMapView
        model={makeMapModel({
          granularity: 'uat',
          series: {
            id: 'total-value',
            data: [
              {
                uat_id: '123',
                uat_code: '123',
                siruta_code: '123',
                uat_name: 'Ion Roată',
                county_code: 'IL',
                county_name: 'Ialomița',
                population: 1_000,
                amount: 100_000,
                total_amount: 100_000,
                per_capita_amount: 100,
              },
              {
                uat_id: '456',
                uat_code: '456',
                siruta_code: '456',
                uat_name: 'Botoșani',
                county_code: 'BT',
                county_name: 'Botoșani',
                population: 2_000,
                amount: 200_000,
                total_amount: 200_000,
                per_capita_amount: 100,
              },
            ],
            min: 100_000,
            max: 200_000,
          },
          selectedCountyProjects: [],
          selectedUatProjects: [],
        })}
        filterState={makeFilterState({
          search: {
            ...makeFilterState().search,
            granularity: 'uat',
            mapLat: 45.88896487328884,
            mapLng: 25,
            mapZoom: 10,
          },
        })}
      />,
    )

    await screen.findByTestId('interactive-map')

    const props = mockState.interactiveMapProps[
      mockState.interactiveMapProps.length - 1
    ] as {
      minZoom?: number
      center?: [number, number]
      zoom?: number
      scrollWheelZoom?: boolean
      defaultScrollWheelZoomEnabled?: boolean
    }

    expect(props.center).toEqual([45.88896487328884, 25])
    expect(props.zoom).toBe(10)
    expect(props.minZoom).toBe(3.5)
    expect(props.scrollWheelZoom).toBe(true)
    expect(props.defaultScrollWheelZoomEnabled).toBeUndefined()
  })

  it('keeps map camera changes out of URL search state', async () => {
    mockState.geoJsonData = UAT_GEOJSON
    const filterState = makeFilterState({
      search: {
        ...makeFilterState().search,
        granularity: 'uat',
      },
    })

    render(
      <PnrrMapView
        model={makeMapModel({
          granularity: 'uat',
          series: {
            id: 'total-value',
            data: [
              {
                uat_id: '123',
                uat_code: '123',
                siruta_code: '123',
                uat_name: 'Ion Roată',
                county_code: 'IL',
                county_name: 'Ialomița',
                population: 1_000,
                amount: 100_000,
                total_amount: 100_000,
                per_capita_amount: 100,
              },
            ],
            min: 100_000,
            max: 100_000,
          },
          selectedCountyProjects: [],
          selectedUatProjects: [PROJECT],
        })}
        filterState={filterState}
      />,
    )

    await screen.findByTestId('interactive-map')

    const props = mockState.interactiveMapProps[
      mockState.interactiveMapProps.length - 1
    ] as {
      onViewChange?: (center: [number, number], zoom: number) => void
    }

    props.onViewChange?.([46.123456, 24.987654], 7.26)

    expect(filterState.setMapView).not.toHaveBeenCalled()
  })

  it('keeps the previous map granularity until the requested model is ready', async () => {
    mockState.geoJsonData = UAT_GEOJSON

    render(
      <PnrrMapView
        model={makeMapModel({
          granularity: 'county',
        })}
        filterState={makeFilterState({
          search: {
            ...makeFilterState().search,
            granularity: 'uat',
          },
        })}
      />,
    )

    await screen.findByTestId('interactive-map')

    const props = mockState.interactiveMapProps[
      mockState.interactiveMapProps.length - 1
    ] as {
      mapViewType?: string
    }

    expect(props.mapViewType).toBe('County')
  })
})
