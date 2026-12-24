import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_CHALLENGE_ENTITY_MAP_PREVIEW_KEY } from '@/features/challenges/components/analysis/challenge-entity-public-maps'

const deployment = vi.hoisted(() => ({ native: false }))
vi.mock('@/lib/api/api-mode', () => ({ isRedesignOnlyApiDeployment: () => deployment.native }))
const navigateMock = vi.fn()
const invalidateMock = vi.fn()
const setSelectedEntityMock = vi.fn()
const challengeEntityAnalysisPagePropsMock = vi.fn()
let mockedParams = { cui: '12345678' }
let mockedSearch: Record<string, unknown> = {}
let mockedLoaderData:
  | {
    initialSettings?: {
      currency: string
      inflationAdjusted: boolean
    }
    entityPageBootstrap?: {
      loaderPayload?: {
        ssrEntityDetailsParams?: {
          cui?: string
        }
        ssrEntityExecutionLineItemsParams?: {
          cui?: string
        }
      }
    }
  }
  | undefined = {
    initialSettings: {
      currency: 'RON',
      inflationAdjusted: false,
    },
    entityPageBootstrap: {
      loaderPayload: {
        ssrEntityDetailsParams: {
          cui: '12345678',
        },
        ssrEntityExecutionLineItemsParams: {
          cui: '12345678',
        },
      },
    },
  }
let campaignProgressState = {
  isReady: true,
  isInitialResolutionReady: true,
  progress: {
    selectedEntityCui: null as string | null,
  },
  setSelectedEntity: setSelectedEntityMock,
}

vi.mock('@tanstack/react-router', () => ({
  createLazyFileRoute: () => () => ({
    useParams: () => mockedParams,
    useSearch: () => mockedSearch,
    useLoaderData: () => mockedLoaderData,
  }),
  useNavigate: () => navigateMock,
  useRouter: () => ({ invalidate: invalidateMock }),
  Link: ({ children, to, search, ...props }: any) => {
    const query = search ? new URLSearchParams(search).toString() : ''
    const href = typeof to === 'string'
      ? `${to}${query ? `?${query}` : ''}`
      : '#'

    return (
      <a href={href} {...props}>
        {children}
      </a>
    )
  },
}))

vi.mock('@/features/campaigns/buget/hooks/use-campaign-progress', () => ({
  useCampaignProgress: () => campaignProgressState,
}))

vi.mock(
  '@/features/challenges/components/analysis/challenge-entity-analysis-page',
  () => ({
    ChallengeEntityAnalysisPage: ({
      entityCui,
      languageQuery,
      state,
      commitmentsGrouping,
      commitmentsDetailLevel,
      analyticsTarget,
      initialSettings,
      ssrLoaderPayload,
      onStateChange,
      insSearch,
      onInsSearchChange,
      onCommitmentsViewStateChange,
      onAnalyticsTargetChange,
      onEntityCuiChange,
      onEntityResolved,
      belowHeader,
    }: any) => {
      challengeEntityAnalysisPagePropsMock({
        insSearch,
        onInsSearchChange,
        entityCui,
        languageQuery,
        state,
        commitmentsGrouping,
        commitmentsDetailLevel,
        analyticsTarget,
        initialSettings,
        ssrLoaderPayload,
      })

      return (
        <>
          {belowHeader}
        <span data-testid="transfers">{String(state.excludeTransfers ?? false)}</span>
          <button type="button" onClick={() => onStateChange?.({ excludeTransfers: true })}>Exclude transfers</button>
          <button type="button" onClick={() => onStateChange?.({ excludeTransfers: false })}>Include transfers</button>
          <div data-testid="analysis-page">
          {entityCui}:{languageQuery ?? 'ro'}:{state.selectedYear}:
          {state.reportType}:{state.activeView}:{state.treemapAccountCategory}:{state.expenseType ?? 'all'}:{state.treemapPrimary}:
          {state.treemapDepth}:{state.treemapPath.join('|')}:{state.evolutionAccountCategory}:
          {state.evolutionPrimary}:{state.mapPreviewKey}:
          {JSON.stringify(analyticsTarget ?? null)}:
          {commitmentsGrouping ?? 'none'}:{commitmentsDetailLevel ?? 'none'}:
          {initialSettings?.currency ?? 'none'}:
          {String(initialSettings?.inflationAdjusted)}:
          {ssrLoaderPayload?.ssrEntityDetailsParams?.cui ?? 'none'}:
          {ssrLoaderPayload?.ssrEntityExecutionLineItemsParams?.cui ?? 'none'}
          <button type="button" onClick={() => onEntityResolved?.()}>
            Resolve entity
          </button>
          <button
            type="button"
            onClick={() =>
              onStateChange?.({
                selectedYear: 2023,
                treemapPath: ['51', '51.01.03'],
                mapPreviewKey: 'local-taxes',
              })
            }
          >
            Change state
          </button>
          <button
            type="button"
            onClick={() =>
              onStateChange?.({
                activeView: 'contracts',
              })
            }
          >
            Change view
          </button>
          <button
            type="button"
            onClick={() =>
              onStateChange?.({
                treemapDepth: 'subchapter',
              })
            }
          >
            Change treemap depth
          </button>
          <button
            type="button"
            onClick={() =>
              onStateChange?.({
                expenseType: 'dezvoltare',
              })
            }
          >
            Change expense type
          </button>
          <button
            type="button"
            onClick={() =>
              onStateChange?.({
                expenseType: undefined,
              })
            }
          >
            Clear expense type
          </button>
          <button
            type="button"
            onClick={() => onCommitmentsViewStateChange?.('ec', 'detailed')}
          >
            Change commitments state
          </button>
          <button
            type="button"
            onClick={() =>
              onAnalyticsTargetChange?.({
                target: {
                  subjectLabel: 'Education salaries',
                  path: [
                    { type: 'fn', code: '65.00' },
                    { type: 'ec', code: '10.01.00' },
                  ],
                },
                view: {
                  tab: 'execution',
                  timeframe: 'selected',
                  commitmentsMetric: 'CREDITE_ANGAJAMENT',
                },
              })
            }
          >
            Open analytics
          </button>
          <button
            type="button"
            onClick={() => onAnalyticsTargetChange?.(null)}
          >
            Close analytics
          </button>
          <button
            type="button"
            onClick={() =>
              onEntityCuiChange?.({
                entityCui: '87654321',
                entityName: 'Cluj-Napoca',
                countyName: 'Cluj',
              })
            }
          >
            Select entity from map
          </button>
        </div>
        </>
      )
    },
  }),
)

describe('PrimarieEntityIndexRoutePage', () => {
  beforeEach(() => {
    deployment.native = false
    mockedParams = { cui: '12345678' }
    mockedSearch = {}
    mockedLoaderData = {
      initialSettings: {
        currency: 'RON',
        inflationAdjusted: false,
      },
      entityPageBootstrap: {
        loaderPayload: {
          ssrEntityDetailsParams: {
            cui: '12345678',
          },
          ssrEntityExecutionLineItemsParams: {
            cui: '12345678',
          },
        },
      },
    }
    campaignProgressState = {
      isReady: true,
      isInitialResolutionReady: true,
      progress: {
        selectedEntityCui: null,
      },
      setSelectedEntity: setSelectedEntityMock,
    }
    navigateMock.mockReset()
    invalidateMock.mockReset()
    setSelectedEntityMock.mockReset()
    challengeEntityAnalysisPagePropsMock.mockReset()
    window.history.replaceState({}, '', '/')
  })

  it('runs the loader again after a server render that could not wait for the institution', async () => {
    mockedLoaderData = { ...(mockedLoaderData as object), recordUnread: true } as typeof mockedLoaderData
    const { PrimarieEntityRoutePage } = await import('./index.lazy')
    render(<PrimarieEntityRoutePage />)
    expect(invalidateMock).toHaveBeenCalledExactlyOnceWith({ sync: true })
  })

  it('renders from the URL param even when campaign progress is unresolved', async () => {
    campaignProgressState = {
      isReady: false,
      isInitialResolutionReady: false,
      progress: {
        selectedEntityCui: '99999999',
      },
      setSelectedEntity: setSelectedEntityMock,
    }
    mockedParams = { cui: '87654321' }

    const { PrimarieEntityRoutePage } = await import('./index.lazy')

    render(<PrimarieEntityRoutePage />)

    expect(screen.getByTestId('analysis-page')).toHaveTextContent(
      `87654321:ro:2026:PRINCIPAL_AGGREGATED:main-info:ch:all:fn:chapter::ch:fn:${DEFAULT_CHALLENGE_ENTITY_MAP_PREVIEW_KEY}:null:none:none:RON:false:12345678:12345678`,
    )
  })

  it('shows the campaign access card above the analysis page', async () => {
    mockedParams = { cui: '4305857' }
    mockedSearch = { lang: 'en' }

    const { PrimarieEntityRoutePage } = await import('./index.lazy')

    render(<PrimarieEntityRoutePage />)

    expect(
      screen.getByRole('link', { name: 'Open campaign' }),
    ).toHaveAttribute('href', '/primarie/4305857/buget/provocari?lang=en')
  })

  it('renders a stable normalized state for invalid URL combinations without a client redirect', async () => {
    mockedSearch = {
      lang: 'en',
      view: 'not-a-view',
      year: 2024,
      report_type: 'DETAILED',
      treemap_account: 'vn',
      treemap_primary: 'ec',
      treemap_path: '51,51.01',
      evolution_account: 'vn',
      evolution_primary: 'ec',
      public_map: 'invalid-map',
      commitments_grouping: 'invalid-grouping',
      commitments_detail_level: 'invalid-detail-level',
      analytics: {
        target: {
          subjectLabel: 'Education salaries',
          path: [
            { type: 'fn', code: '65.00' },
            { type: 'ec', code: '10.01.00' },
            { type: 'fn', code: '65.02' },
          ],
        },
      },
    }

    const { PrimarieEntityRoutePage } = await import('./index.lazy')

    render(<PrimarieEntityRoutePage />)

    expect(screen.getByTestId('analysis-page')).toHaveTextContent(
      `12345678:en:2024:DETAILED:main-info:vn:all:fn:chapter:51|51.01:vn:fn:${DEFAULT_CHALLENGE_ENTITY_MAP_PREVIEW_KEY}:{"target":{"subjectLabel":"Education salaries","path":[{"type":"fn","code":"65.02"},{"type":"ec","code":"10.01"}]},"view":{"tab":"execution","timeframe":"selected","commitmentsMetric":"CREDITE_ANGAJAMENT"}}:none:none:RON:false:12345678:12345678`,
    )
    expect(navigateMock).not.toHaveBeenCalled()
  })

  it('reads transferFilter=no-transfers as excluded transfers and writes the choice back', async () => {
    mockedSearch = { transferFilter: 'no-transfers' }

    const { PrimarieEntityRoutePage } = await import('./index.lazy')

    const view = render(<PrimarieEntityRoutePage />)

    expect(screen.getByTestId('transfers')).toHaveTextContent('true')

    fireEvent.click(screen.getByRole('button', { name: 'Include transfers' }))
    await waitFor(() => expect(navigateMock).toHaveBeenCalled())
    const included = navigateMock.mock.calls[navigateMock.mock.calls.length - 1]?.[0].search(mockedSearch)
    expect(included).not.toHaveProperty('transferFilter')

    navigateMock.mockClear()
    mockedSearch = {}
    view.rerender(<PrimarieEntityRoutePage />)
    expect(screen.getByTestId('transfers')).toHaveTextContent('false')
    fireEvent.click(screen.getByRole('button', { name: 'Exclude transfers' }))
    await waitFor(() => expect(navigateMock).toHaveBeenCalled())
    const excluded = navigateMock.mock.calls[navigateMock.mock.calls.length - 1]?.[0].search(mockedSearch)
    expect(excluded.transferFilter).toBe('no-transfers')
  })

  it('keeps transfers included without transferFilter or with another value', async () => {
    mockedSearch = { transferFilter: 'transfers-only' }

    const { PrimarieEntityRoutePage } = await import('./index.lazy')

    render(<PrimarieEntityRoutePage />)

    expect(screen.getByTestId('transfers')).toHaveTextContent('false')
  })

  it('hydrates expense_type from the URL and writes it back through state changes', async () => {
    mockedSearch = {
      expense_type: 'functionare',
    }

    const { PrimarieEntityRoutePage } = await import('./index.lazy')

    render(<PrimarieEntityRoutePage />)

    expect(screen.getByTestId('analysis-page')).toHaveTextContent(
      `12345678:ro:2026:PRINCIPAL_AGGREGATED:main-info:ch:functionare:fn:chapter::ch:fn:${DEFAULT_CHALLENGE_ENTITY_MAP_PREVIEW_KEY}:null:none:none:RON:false:12345678:12345678`,
    )

    fireEvent.click(screen.getByRole('button', { name: 'Change expense type' }))

    await waitFor(() => {
      expect(navigateMock).toHaveBeenCalled()
    })

    const setExpenseTypeCall =
      navigateMock.mock.calls[navigateMock.mock.calls.length - 1]?.[0]
    const setExpenseTypeSearch = setExpenseTypeCall.search(mockedSearch)

    expect(setExpenseTypeSearch.expense_type).toBe('dezvoltare')

    navigateMock.mockClear()

    fireEvent.click(screen.getByRole('button', { name: 'Clear expense type' }))

    await waitFor(() => {
      expect(navigateMock).toHaveBeenCalled()
    })

    const clearExpenseTypeCall =
      navigateMock.mock.calls[navigateMock.mock.calls.length - 1]?.[0]
    const clearExpenseTypeSearch = clearExpenseTypeCall.search(mockedSearch)

    expect(clearExpenseTypeSearch).not.toHaveProperty('expense_type')
  })

  it('renders legacy public map ids using the local preview key without a client redirect', async () => {
    mockedSearch = {
      public_map: 'gxnEfLoy3EqI',
    }

    const { PrimarieEntityRoutePage } = await import('./index.lazy')

    render(<PrimarieEntityRoutePage />)

    expect(screen.getByTestId('analysis-page')).toHaveTextContent(
      '12345678:ro:2026:PRINCIPAL_AGGREGATED:main-info:ch:all:fn:chapter::ch:fn:local-taxes:null:none:none:RON:false:12345678:12345678',
    )
    expect(navigateMock).not.toHaveBeenCalled()
  })

  it('passes SSR params through the shared bootstrap loader payload', async () => {
    mockedLoaderData = {
      initialSettings: {
        currency: 'RON',
        inflationAdjusted: false,
      },
      entityPageBootstrap: {
        loaderPayload: {
          ssrEntityDetailsParams: {
            cui: 'shared-details',
          },
          ssrEntityExecutionLineItemsParams: {
            cui: 'shared-line-items',
          },
        },
      },
    }

    const { PrimarieEntityRoutePage } = await import('./index.lazy')

    render(<PrimarieEntityRoutePage />)

    expect(screen.getByTestId('analysis-page')).toHaveTextContent(
      'shared-details:shared-line-items',
    )
    expect(challengeEntityAnalysisPagePropsMock).toHaveBeenCalledWith(
      expect.objectContaining({
        ssrLoaderPayload: {
          ssrEntityDetailsParams: {
            cui: 'shared-details',
          },
          ssrEntityExecutionLineItemsParams: {
            cui: 'shared-line-items',
          },
        },
      }),
    )
    const lastProps =
      challengeEntityAnalysisPagePropsMock.mock.calls[
        challengeEntityAnalysisPagePropsMock.mock.calls.length - 1
      ]?.[0]
    expect(lastProps).not.toHaveProperty('ssrEntityDetailsParams')
    expect(lastProps).not.toHaveProperty('ssrEntityExecutionLineItemsParams')
  })

  it('does not write shared selected entity state when the entity resolves successfully', async () => {
    mockedParams = { cui: '87654321' }

    const { PrimarieEntityRoutePage } = await import('./index.lazy')

    render(<PrimarieEntityRoutePage />)

    fireEvent.click(screen.getByRole('button', { name: 'Resolve entity' }))

    await waitFor(() => {
      expect(screen.getByTestId('analysis-page')).toBeInTheDocument()
    })

    expect(setSelectedEntityMock).not.toHaveBeenCalled()
  })

  it('does not overwrite campaign progress when the entity never resolves', async () => {
    mockedParams = { cui: 'invalid-cui' }

    const { PrimarieEntityRoutePage } = await import('./index.lazy')

    render(<PrimarieEntityRoutePage />)

    await waitFor(() => {
      expect(screen.getByTestId('analysis-page')).toBeInTheDocument()
    })

    expect(setSelectedEntityMock).not.toHaveBeenCalled()
  })

  it('writes user state changes back into the URL search', async () => {
    mockedSearch = {
      lang: 'en',
      currency: 'EUR',
      inflation_adjusted: true,
      view: 'main-info',
      report_type: 'PRINCIPAL_AGGREGATED',
      year: 2025,
      treemap_account: 'ch',
      treemap_primary: 'fn',
      treemap_depth: 'chapter',
      evolution_account: 'ch',
      evolution_primary: 'fn',
      public_map: DEFAULT_CHALLENGE_ENTITY_MAP_PREVIEW_KEY,
      insDataset: 'POP107D',
      insRoot: 'population',
      insSourcePins: ['D0:0', 'D1:-5'],
      insSourceUnit: null,
      insSourceCadence: 'SEMESTRIAL',
    }

    const { PrimarieEntityRoutePage } = await import('./index.lazy')

    render(<PrimarieEntityRoutePage />)

    navigateMock.mockClear()
    fireEvent.click(screen.getByRole('button', { name: 'Change state' }))

    await waitFor(() => {
      expect(navigateMock).toHaveBeenCalled()
    })

    const updateCall = navigateMock.mock.calls[0]?.[0]
    const nextSearch = updateCall.search(mockedSearch)

    expect(updateCall.resetScroll).toBe(false)
    expect(nextSearch).toMatchObject({
      lang: 'en',
      currency: 'EUR',
      inflation_adjusted: true,
      view: 'main-info',
      year: 2023,
      treemap_path: '51,51.01.03',
      treemap_depth: 'chapter',
      public_map: 'local-taxes',
      insDataset: 'POP107D',
      insRoot: 'population',
      insSourcePins: ['D0:0', 'D1:-5'],
      insSourceUnit: null,
      insSourceCadence: 'SEMESTRIAL',
    })
  })

  it('writes treemap depth changes back into the URL search and resets the path', async () => {
    mockedSearch = {
      view: 'main-info',
      treemap_account: 'ch',
      treemap_primary: 'fn',
      treemap_depth: 'chapter',
      treemap_path: '51,51.01.03',
    }

    const { PrimarieEntityRoutePage } = await import('./index.lazy')

    render(<PrimarieEntityRoutePage />)

    navigateMock.mockClear()
    fireEvent.click(screen.getByRole('button', { name: 'Change treemap depth' }))

    await waitFor(() => {
      expect(navigateMock).toHaveBeenCalled()
    })

    const updateCall = navigateMock.mock.calls[0]?.[0]
    const nextSearch = updateCall.search(mockedSearch)

    expect(updateCall.replace).toBe(true)
    expect(updateCall.resetScroll).toBe(false)
    expect(nextSearch).toMatchObject({
      view: 'main-info',
      treemap_account: 'ch',
      treemap_primary: 'fn',
      treemap_depth: 'subchapter',
    })
    expect(nextSearch).not.toHaveProperty('treemap_path')
  })

  it('pushes history and resets scroll when the active view changes', async () => {
    mockedSearch = {
      view: 'main-info',
    }

    const { PrimarieEntityRoutePage } = await import('./index.lazy')

    render(<PrimarieEntityRoutePage />)

    navigateMock.mockClear()
    fireEvent.click(screen.getByRole('button', { name: 'Change view' }))

    await waitFor(() => {
      expect(navigateMock).toHaveBeenCalled()
    })

    const updateCall = navigateMock.mock.calls[0]?.[0]
    const nextSearch = updateCall.search(mockedSearch)

    expect(updateCall.replace).toBe(false)
    expect(updateCall.resetScroll).toBe(true)
    expect(nextSearch).toMatchObject({
      view: 'contracts',
    })
  })

  it('writes commitments view state back into the URL search', async () => {
    mockedSearch = {
      view: 'commitments',
      commitments_grouping: 'fn',
      commitments_detail_level: 'chapter',
    }

    const { PrimarieEntityRoutePage } = await import('./index.lazy')

    render(<PrimarieEntityRoutePage />)

    navigateMock.mockClear()
    fireEvent.click(
      screen.getByRole('button', { name: 'Change commitments state' }),
    )

    await waitFor(() => {
      expect(navigateMock).toHaveBeenCalled()
    })

    const updateCall = navigateMock.mock.calls[0]?.[0]
    const nextSearch = updateCall.search(mockedSearch)

    expect(updateCall.replace).toBe(true)
    expect(updateCall.resetScroll).toBe(false)
    expect(nextSearch).toMatchObject({
      view: 'commitments',
      commitments_grouping: 'ec',
      commitments_detail_level: 'detailed',
    })
  })

  it('writes analytics target changes back into the URL search', async () => {
    mockedSearch = {
      view: 'main-info',
    }

    const { PrimarieEntityRoutePage } = await import('./index.lazy')

    render(<PrimarieEntityRoutePage />)

    navigateMock.mockClear()
    fireEvent.click(screen.getByRole('button', { name: 'Open analytics' }))

    await waitFor(() => {
      expect(navigateMock).toHaveBeenCalled()
    })

    const updateCall = navigateMock.mock.calls[0]?.[0]
    const nextSearch = updateCall.search(mockedSearch)

    expect(updateCall.replace).toBe(true)
    expect(updateCall.resetScroll).toBe(false)
    expect(nextSearch).toMatchObject({
      view: 'main-info',
      analytics: {
        target: {
          subjectLabel: 'Education salaries',
          path: [
            { type: 'fn', code: '65' },
            { type: 'ec', code: '10.01' },
          ],
        },
        view: {
          tab: 'execution',
          timeframe: 'selected',
          commitmentsMetric: 'CREDITE_ANGAJAMENT',
        },
      },
    })
  })

  it('removes the analytics target from the URL when the modal closes', async () => {
    mockedSearch = {
      analytics: {
        target: {
          subjectLabel: 'Education salaries',
          path: [
            { type: 'fn', code: '65.02' },
            { type: 'ec', code: '10.01' },
          ],
        },
        view: {
          tab: 'execution',
          timeframe: 'selected',
          commitmentsMetric: 'CREDITE_ANGAJAMENT',
        },
      },
    }

    const { PrimarieEntityRoutePage } = await import('./index.lazy')

    render(<PrimarieEntityRoutePage />)

    navigateMock.mockClear()
    fireEvent.click(screen.getByRole('button', { name: 'Close analytics' }))

    await waitFor(() => {
      expect(navigateMock).toHaveBeenCalled()
    })

    const updateCall = navigateMock.mock.calls[0]?.[0]
    const nextSearch = updateCall.search(mockedSearch)

    expect(nextSearch).not.toHaveProperty('analytics')
  })

  it('routes map-selected entities through the current primarie page and preserves search', async () => {
    mockedSearch = {
      lang: 'en',
      view: 'main-info',
      public_map: 'local-taxes',
      insDataset: 'POP107D',
      insRoot: 'population',
      insSourcePins: ['D0:0', 'D1:-5'],
      insSourceUnit: null,
      insSourceCadence: 'SEMESTRIAL',
    }
    window.history.replaceState(
      {},
      '',
      '/primarie/12345678?insDataset=POP107D&insRoot=population',
    )

    const { PrimarieEntityRoutePage } = await import('./index.lazy')

    render(<PrimarieEntityRoutePage />)

    navigateMock.mockClear()
    fireEvent.click(
      screen.getByRole('button', { name: 'Select entity from map' }),
    )

    expect(
      screen.getByRole('heading', {
        name: 'Switch to a different city hall?',
      }),
    ).toBeInTheDocument()
    expect(screen.getByText('City Hall Cluj-Napoca')).toBeInTheDocument()
    expect(screen.getByText('Cluj · CUI 87654321')).toBeInTheDocument()

    expect(navigateMock).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: 'Open analysis' }))

    await waitFor(() => {
      expect(navigateMock).toHaveBeenCalled()
    })

    const updateCall = navigateMock.mock.calls[0]?.[0]
    const nextSearch = updateCall.search(mockedSearch)

    expect(updateCall).toMatchObject({
      to: '/primarie/$cui',
      params: { cui: '87654321' },
      replace: false,
      resetScroll: false,
    })
    expect(nextSearch).toMatchObject({
      lang: 'en',
      view: 'main-info',
      public_map: 'local-taxes',
      insDataset: 'POP107D',
      insRoot: 'population',
      insSourcePins: ['D0:0', 'D1:-5'],
      insSourceUnit: null,
      insSourceCadence: 'SEMESTRIAL',
    })
  })

  it('does not navigate when the map selection confirmation is cancelled', async () => {
    const { PrimarieEntityRoutePage } = await import('./index.lazy')

    render(<PrimarieEntityRoutePage />)

    navigateMock.mockClear()
    fireEvent.click(
      screen.getByRole('button', { name: 'Select entity from map' }),
    )

    expect(
      screen.getByRole('heading', {
        name: 'Schimbi primăria?',
      }),
    ).toBeInTheDocument()
    expect(screen.getByText('Primăria Cluj-Napoca')).toBeInTheDocument()
    expect(screen.getByText('Cluj · CUI 87654321')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Anulează' }))

    await waitFor(() => {
      expect(
        screen.queryByRole('heading', {
          name: 'Schimbi primăria?',
        }),
      ).not.toBeInTheDocument()
    })

    expect(navigateMock).not.toHaveBeenCalled()
  })

it('keeps native INS router values intact instead of merging stale window values', async () => {
  const { PrimarieEntityRoutePage } = await import('./index.lazy')
  deployment.native = true
  mockedSearch = { view: 'ins', insDataset: 'POP107D', insSourcePins: ['D0:0', 'D1:210'], insSourceUnit: null, insSeries: 'D0:4' }
  window.history.replaceState({}, '', '/?insDataset=STALE&insSeries=D0:99')
  render(<PrimarieEntityRoutePage />)
  const pageProps = challengeEntityAnalysisPagePropsMock.mock.lastCall?.[0]
  expect(pageProps.insSearch).toEqual(mockedSearch)
  navigateMock.mockClear()
  pageProps.onInsSearchChange({ insSourcePins: ['D0:5'], insSeries: undefined })
  const next = navigateMock.mock.lastCall?.[0].search(mockedSearch)
  expect(next).toMatchObject({ insDataset: 'POP107D', insSourcePins: ['D0:5'], insSourceUnit: null })
  expect(next).not.toHaveProperty('insSeries')
})

})
