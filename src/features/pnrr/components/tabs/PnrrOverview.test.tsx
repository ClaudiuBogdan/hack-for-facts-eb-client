import { PnrrCurrencyProvider } from '../../lib/PnrrCurrencyProvider'
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { usePnrrFilterState } from '../../hooks/usePnrrFilterState'
import { makeFixtureRelease } from '../../lib/pnrr-api-snapshot.fixture'
import { computeAggregates } from '../../lib/data-transform'
import { PnrrOverview, type PnrrOverviewMetricStats } from './PnrrOverview'
import type { PnrrProject } from '@/schemas/pnrr'
import type { PnrrWorkerOverviewModel } from '../../workers/pnrr-worker-types'

vi.mock('../PnrrMapPreview', () => ({
  PnrrMapPreview: () => <div data-testid="pnrr-map-preview" />,
}))

vi.mock('../PnrrProjectsPreview', () => ({
  PnrrProjectsPreview: () => <div data-testid="pnrr-projects-preview" />,
}))

vi.mock('../PnrrEmblematicProjects', () => ({
  PnrrEmblematicProjects: () => <div data-testid="pnrr-emblematic-projects" />,
}))

vi.mock('../table/PnrrProjectDrawer', () => ({
  PnrrProjectDrawer: () => null,
}))

vi.mock('../charts/PnrrProgressHistogram', () => ({
  PnrrProgressHistogram: () => <div data-testid="pnrr-progress-histogram" />,
}))

vi.mock('../charts/PnrrFundingBar', () => ({
  PnrrFundingBar: () => <div data-testid="pnrr-funding-bar" />,
}))

// The overview's server reads (a project detail, the map preview) are
// release-pinned queries, tested in `usePnrrData.test.tsx`.
vi.mock('../../hooks/usePnrrData', () => ({
  usePnrrProjectDetail: () => ({
    data: { project: null },
    error: null,
    isError: false,
    isLoading: false,
  }),
  usePnrrServerOverviewMapPreview: () => ({ data: undefined, isError: false }),
}))

function makeFilterState(): ReturnType<typeof usePnrrFilterState> {
  return {
    search: {
      view: 'overview',
      page: 1,
      pageSize: 25,
      sortBy: 'value',
      sortOrder: 'desc',
      beneficiarySortBy: 'value',
      beneficiarySortOrder: 'desc',
      beneficiaryPage: 1,
      onlyAnomalies: false,
      excludeMicro: false,
      granularity: 'county',
      includeNational: true,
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
    setOnlyAnomalies: vi.fn(),
    setExcludeMicro: vi.fn(),
    setAnomalyTypes: vi.fn(),
    setDataQualitySignalTypes: vi.fn(),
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
    openAnomalyInfoPanel: vi.fn(),
    closePanel: vi.fn(),
    closeProjectPanel: vi.fn(),
    clearFilters: vi.fn(),
  }
}

function makeCachedStats(): PnrrOverviewMetricStats {
  return {
    rawTotalValue: 1_200_000,
    projectCount: 42,
    projectRecordCount: 45,
    markedCompleteCount: 12,
    loanTotal: 250_000,
    missingFinProgressCount: 8,
  }
}

function makeProject(overrides: Partial<PnrrProject>): PnrrProject {
  return {
    id: 'project-1',
    engagementId: 'engagement-1',
    title: 'Test project',
    beneficiary: 'Test beneficiary',
    cui: '123',
    county: 'Național',
    locality: 'Național',
    fundingSource: 'grant',
    listedFundingRon: 100,
    techProgress: 50,
    finProgress: 40,
    status: 'mid-progress',
    componentCode: 'C4',
    measureCode: 'I1',
    measureFullCode: 'C4-I1',
    cri: 'test',
    anomalies: [],
    dataQualitySignals: [],
    isReform: false,
    entityType: 'public',
    beneficiaryType: 'other-public',
    sirutaCode: null,
    ...overrides,
  }
}

function makeOverview(
  overrides: Partial<PnrrWorkerOverviewModel> = {},
): PnrrWorkerOverviewModel {
  return {
    aggregates: computeAggregates([]),
    topComponents: [],
    topCounties: [],
    topBeneficiaries: [],
    beneficiaryRankingSource: 'listed-project-value',
    beneficiaryRankingScope: 'filtered',
    projectPreviewRows: [],
    emblematicProjectRows: [],
    histogram: {
      tech: {
        data: [],
        countCoveragePercent: 0,
        valueCoveragePercent: 0,
        validCount: 0,
        validValue: 0,
        totalRecordCount: 0,
        totalValue: 0,
      },
      fin: {
        data: [],
        countCoveragePercent: 0,
        valueCoveragePercent: 0,
        validCount: 0,
        validValue: 0,
        totalRecordCount: 0,
        totalValue: 0,
      },
      gap: {
        data: [],
        countCoveragePercent: 0,
        valueCoveragePercent: 0,
        validCount: 0,
        validValue: 0,
        totalRecordCount: 0,
        totalValue: 0,
      },
    },
    mapPreview: {
      seriesId: 'total-value',
      granularity: 'county',
      series: {
        id: 'total-value',
        data: [],
        min: 0,
        max: 0,
      },
      nationalCount: 0,
      unmappedCount: 0,
      uatProjectCount: 0,
      selectedUat: null,
      selectedCountyProjects: [],
      selectedUatProjects: [],
    },
    ...overrides,
  }
}

describe('PnrrOverview', () => {
  it('renders cached metric cards and the lower skeleton while full data loads', () => {
    render(
      <PnrrOverview
        aggregates={computeAggregates([])}
        filterState={makeFilterState()}
        cachedStats={makeCachedStats()}
        isLoadingFullData
      />,
    )

    expect(screen.getAllByText('Unavailable for this release')).toHaveLength(3)
    expect(screen.getByText(/12 marked complete by MIPE/)).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: /What changed|Project data details/ }),
    ).not.toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent(
      /Se încarcă setul complet de date PNRR|Loading the full PNRR dataset/,
    )
    expect(screen.getByTestId('pnrr-content-skeleton')).toBeInTheDocument()
    expect(screen.queryByTestId('pnrr-metric-skeleton-row')).not.toBeInTheDocument()
    expect(screen.queryByTestId('pnrr-map-preview')).not.toBeInTheDocument()
  })

  it('uses official allocation for cached SSR headline metrics', () => {
    render(
      <PnrrOverview
        aggregates={computeAggregates([])}
        filterState={makeFilterState()}
        cachedStats={makeCachedStats()}
        officialAllocatedTotalEur={2_000_000}
        isLoadingFullData
      />,
    )

    expect(screen.getByText('Total PNRR allocation')).toBeInTheDocument()
    expect(document.body).toHaveTextContent(/2 (M|mil\.) EUR/)
    expect(screen.getByText('Listed projects')).toBeInTheDocument()
  })

  it('uses official allocated total for the unfiltered headline metric', () => {
    const projects = [
      makeProject({
        listedFundingRon: 100,
      }),
    ]

    render(
      <PnrrOverview
        aggregates={computeAggregates(projects)}
        filterState={makeFilterState()}
        officialAllocatedTotalEur={200}
        officialReceivedTotalEur={0}
        officialPaidTotalEur={110}
      />,
    )

    expect(screen.getByText('Total PNRR allocation')).toBeInTheDocument()
    expect(screen.getByText('Listed projects')).toBeInTheDocument()
    expect(screen.getByText('Received from the EU')).toBeInTheDocument()
    expect(screen.getByText('0')).toBeInTheDocument()
    expect(screen.getByText('110')).toBeInTheDocument()
    expect(screen.getByText('Project payments').parentElement).toHaveTextContent(/^Project payments110 EUR$/)
    expect(screen.queryByText('What changed')).not.toBeInTheDocument()
  })

  it('converts the three MIPE totals together and leaves the project count alone', () => {
    const rates = { year: 2026, months: 11, ronPerEur: 5.2079, ronPerUsd: 4.5207 }
    const overview = (
      <PnrrOverview
        aggregates={computeAggregates([makeProject({})])}
        filterState={makeFilterState()}
        officialAllocatedTotalEur={20_106_860_700}
        officialReceivedTotalEur={13_274_906_265}
        officialPaidTotalEur={16_117_396_968.77}
      />
    )
    const { container, rerender } = render(<PnrrCurrencyProvider rates={rates}>{overview}</PnrrCurrencyProvider>)
    const figures = () => Array.from(container.querySelectorAll('dl dt + dd'))
    expect(figures().map((el) => el.firstElementChild?.textContent)).toEqual(['20.11', '13.27', '16.12', '1'])
    rerender(<PnrrCurrencyProvider currency="RON" rates={rates}>{overview}</PnrrCurrencyProvider>)
    expect(figures().map((el) => el.firstElementChild?.textContent)).toEqual(['104.71', '69.13', '83.94', '1'])
    for (const el of figures().slice(0, 3)) {
      expect(el).toHaveTextContent('RON')
      expect(el.getAttribute('title')).toMatch(/EUR|€/)
    }
    rerender(<PnrrCurrencyProvider currency="USD" rates={rates}>{overview}</PnrrCurrencyProvider>)
    for (const el of figures().slice(0, 3)) expect(el).toHaveTextContent('USD')
    expect(figures()[3]).toHaveTextContent(/^1$/)
    // Without rates the national totals stay in the euros MIPE publishes, whatever the reader chose.
    rerender(<PnrrCurrencyProvider currency="RON" rates={null}>{overview}</PnrrCurrencyProvider>)
    expect(figures().map((el) => el.firstElementChild?.textContent)).toEqual(['20.11', '13.27', '16.12', '1'])
    for (const el of figures().slice(0, 3)) {
      expect(el).toHaveTextContent('EUR')
      expect(el).not.toHaveAttribute('title')
    }
  })

  it('hides national amounts when projects are filtered', () => {
    const filters = makeFilterState()
    render(
      <PnrrOverview
        aggregates={computeAggregates([makeProject({})])}
        filterState={{ ...filters, search: { ...filters.search, components: ['C9'] } }}
        officialAllocatedTotalEur={200}
        officialPaidTotalEur={110}
        officialReceivedTotalEur={90}
      />,
    )
    expect(screen.getByText('Selected projects')).toBeInTheDocument()
    expect(screen.queryByText('Total PNRR allocation')).not.toBeInTheDocument()
    expect(screen.queryByText('Received from the EU')).not.toBeInTheDocument()
    expect(screen.queryByText('Project payments')).not.toBeInTheDocument()
  })

  it('keeps the previous-list comparison collapsed and pinned to one release', () => {
    const props = {
      aggregates: {
        ...computeAggregates([]),
        projectCount: 19833,
        missingFinProgressCount: 8,
        noFinancialProgressCount: 5,
      },
      filterState: makeFilterState(),
      release: makeFixtureRelease('pnrr-release-v1:pnrr-v2-20261213T140237Z-a1de37def5e9', {
        completedAt: '2026-12-13 14:03:03.853132+00',
        lanes: [{ ...makeFixtureRelease().lanes[0], asOf: '2026-12-07 00:00:00+00' }],
      }),
    }
    const { rerender } = render(<PnrrOverview {...props} />)
    const trigger = screen.getByRole('button', { name: /What changed/ })
    expect(trigger).toHaveAttribute('aria-expanded', 'false')
    expect(trigger).toHaveTextContent('16:03')
    expect(trigger.querySelector('time')).toHaveAttribute('datetime', '2026-12-13T14:03:03.853Z')
    expect(screen.getByText('All projects').compareDocumentPosition(trigger) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    fireEvent.click(trigger)
    expect(screen.getByText(/MIPE project list dated/)).toHaveTextContent(/7.*2026/)
    expect(screen.getByText(/no longer appear/)).toBeInTheDocument()
    expect(screen.getByText(/Grants .*Loans .*Mixed/)).toBeInTheDocument()
    expect(screen.getByText(/5 projects without reported financial progress and 3 with partial data/)).toBeInTheDocument()
    rerender(<PnrrOverview {...props} release={makeFixtureRelease('different-release', { completedAt: '2026-07-14T11:00:00Z' })} />)
    expect(screen.queryByText(/no longer appear/)).not.toBeInTheDocument()
    expect(screen.queryByText(/What changed/)).not.toBeInTheDocument()
    expect(screen.getByText(/Bucharest time/)).toHaveTextContent('14:00')
    rerender(<PnrrOverview {...props} release={null} />)
    expect(screen.queryByText(/Bucharest time/)).not.toBeInTheDocument()
  })

  it('renders beneficiary values from the main project dataset without React key warnings', () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
    const projects = [
      makeProject({
        id: 'project-123',
        engagementId: 'engagement-123',
        beneficiary:
          'DIRECTIA GENERALA DE ASISTENTA SOCIALA SI PROTECTIA COPILULUI',
        cui: '123',
        listedFundingRon: 120,
      }),
      makeProject({
        id: 'project-456',
        engagementId: 'engagement-456',
        beneficiary:
          'DIRECTIA GENERALA DE ASISTENTA SOCIALA SI PROTECTIA COPILULUI',
        cui: '456',
        listedFundingRon: 80,
      }),
    ]

    try {
      render(
        <PnrrOverview
          aggregates={computeAggregates(projects)}
          filterState={makeFilterState()}
          overview={makeOverview({
            topBeneficiaries: [
              {
                id: '123',
                itemKey: 'Test 123',
                label:
                  'DIRECTIA GENERALA DE ASISTENTA SOCIALA SI PROTECTIA COPILULUI',
                listedFundingRon: 120,
                count: 1,
                pct: 60,
              },
              {
                id: '456',
                itemKey: 'Test 456',
                label:
                  'DIRECTIA GENERALA DE ASISTENTA SOCIALA SI PROTECTIA COPILULUI',
                listedFundingRon: 80,
                count: 1,
                pct: 40,
              },
            ],
          })}
        />,
      )

      expect(
        screen.getByText('Top beneficiaries by listed EU funding (Top 100)'),
      ).toBeInTheDocument()
      expect(
        screen.getAllByText(
          'DIRECTIA GENERALA DE ASISTENTA SOCIALA SI PROTECTIA COPILULUI',
        ),
      ).toHaveLength(2)
      expect(screen.getAllByText('1 project', { normalizer: (text) => text.trim() })).toHaveLength(2)
      expect(
        consoleError.mock.calls.some((call) =>
          call.some((argument) =>
            String(argument).includes('Encountered two children with the same key'),
          ),
        ),
      ).toBe(false)
    } finally {
      consoleError.mockRestore()
    }
  })

  it('uses worker payment rows for the overview beneficiary leaderboard', () => {
    const projects = [
      makeProject({
        beneficiary:
          'COMPANIA NAŢIONALĂ DE ADMINISTRARE A INFRASTRUCTURII RUTIERE S.A.',
        cui: '16054368',
        listedFundingRon: 2_000,
      }),
    ]

    render(
      <PnrrOverview
        aggregates={computeAggregates(projects)}
        filterState={makeFilterState()}
        overview={makeOverview({
          topBeneficiaries: [
            {
              id: '16054368',
              itemKey: 'payment:16054368',
              label:
                'COMPANIA NAŢIONALĂ DE ADMINISTRARE A INFRASTRUCTURII RUTIERE S.A.',
              listedFundingRon: 1_000,
              count: 1,
              pct: 100,
              secondaryListedFundingRon: 2_000,
            },
          ],
        })}
      />,
    )

    expect(
      screen.getByText('Top beneficiaries by reported amounts received (Top 100)'),
    ).toBeInTheDocument()
    expect(screen.queryByText('received:')).not.toBeInTheDocument()
    expect(screen.getAllByText(/Listed EU funding/).length).toBeGreaterThan(0)
    expect(screen.queryByText('share of total paid')).not.toBeInTheDocument()
    expect(
      screen.queryByText(/Amounts received are read from the official file/),
    ).not.toBeInTheDocument()
  })
})
