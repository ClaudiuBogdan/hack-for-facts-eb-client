import { CancelledError, QueryClient, dehydrate, hydrate } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const deployment = vi.hoisted(() => ({ native: false }))
vi.mock('@/lib/api/api-mode', () => ({ isRedesignOnlyApiDeployment: () => deployment.native }))
const routeStub = vi.fn((options: Record<string, unknown>) => options)
const createIsomorphicFnMock = vi.fn(() => {
  let clientImpl: (() => unknown) | undefined
  let serverImpl: (() => unknown | Promise<unknown>) | undefined

  const isomorphicFn = async () => {
    if (typeof window === 'undefined') {
      return serverImpl?.()
    }

    return clientImpl?.()
  }

  return Object.assign(isomorphicFn, {
    client(implementation: () => unknown) {
      clientImpl = implementation
      return this
    },
    server(implementation: () => unknown | Promise<unknown>) {
      serverImpl = implementation
      return this
    },
  })
})
const getRequestUrlMock = vi.fn(
  () => new URL('https://transparenta.eu/entities/4305857'),
)
const setResponseStatusMock = vi.fn()
const entityDetailsQueryOptionsMock = vi.fn()
const entityExecutionLineItemsQueryOptionsMock = vi.fn()
const buildEntityRouteHeadMock = vi.fn(() => ({ meta: [] }))
const geoJsonQueryOptionsMock = vi.fn()
const heatmapUATQueryOptionsMock = vi.fn()
const heatmapJudetQueryOptionsMock = vi.fn()
const getTopFunctionalGroupCodesMock = vi.fn()
const getChartAnalyticsMock = vi.fn()
const generateHashMock = vi.fn(() => 'hash-123')
const readClientCurrencyPreferenceMock = vi.fn(() => null)
const readClientInflationAdjustedPreferenceMock = vi.fn(() => null)

vi.mock('@tanstack/react-router', () => ({
  createFileRoute: () => routeStub,
  redirect: (options: unknown) => Object.assign(new Error('Redirect'), { options }),
  notFound: () => Object.assign(new Error('NotFound'), { isNotFound: true }),
  isNotFound: (error: unknown) => (error as { isNotFound?: boolean } | null)?.isNotFound === true,
  isRedirect: (error: unknown) => (error as { options?: unknown } | null)?.options !== undefined,
}))

// The pages a code that is no institution may have of its own; none, unless a test says so.
const ownPagesMock = vi.hoisted(() => vi.fn())
vi.mock('@/lib/graphql/graphql-client', async (importOriginal) => ({ ...(await importOriginal<object>()), graphqlQuery: ownPagesMock }))
const NO_PURCHASES = { blocks: [{ recordCount: '0', meta: { answerability: 'served' } }] }
const NO_OWN_PAGE = { publicEnterprise: null, company: null, ngoOrganizationProfile: null, direct: NO_PURCHASES, awards: NO_PURCHASES }

vi.mock('@tanstack/react-start', () => ({
  createIsomorphicFn: createIsomorphicFnMock,
}))

vi.mock('@tanstack/react-start/server', () => ({
  getRequestUrl: getRequestUrlMock,
  setResponseStatus: setResponseStatusMock,
}))

vi.mock('@/components/entities/validation', () => ({
  entitySearchSchema: {
    parse: (value: unknown) => value,
    schema: () => ({ shape: { lang: {}, year: {}, view: {}, report_type: {} } }),
  },
}))

const entityPagePendingMock = vi.hoisted(() => () => null)

vi.mock('@/features/entities/components/entity-page-pending', () => ({
  EntityPagePending: entityPagePendingMock,
}))

const createPublicPageCacheHeadersMock = vi.fn(() => ({}))
const createNoStoreHeadersMock = vi.fn(() => ({ 'Cache-Control': 'no-store' }))

vi.mock('@/lib/http-cache', () => ({
  createPublicPageCacheHeaders: createPublicPageCacheHeadersMock,
  createNoStoreHeaders: createNoStoreHeadersMock,
}))

vi.mock('@/features/entities/seo/entity-share-seo', () => ({
  buildEntityRouteHead: buildEntityRouteHeadMock,
}))

vi.mock('@/lib/hooks/useEntityDetails', () => ({
  entityDetailsQueryOptions: entityDetailsQueryOptionsMock,
  entityExecutionLineItemsQueryOptions:
    entityExecutionLineItemsQueryOptionsMock,
}))

vi.mock('@/hooks/useGeoJson', () => ({
  geoJsonQueryOptions: geoJsonQueryOptionsMock,
}))

vi.mock('@/hooks/useHeatmapData', () => ({
  heatmapUATQueryOptions: heatmapUATQueryOptionsMock,
  heatmapJudetQueryOptions: heatmapJudetQueryOptionsMock,
}))

vi.mock('@/lib/analytics-utils', () => ({
  getTopFunctionalGroupCodes: getTopFunctionalGroupCodesMock,
}))

vi.mock('@/lib/api/charts', () => ({
  getChartAnalytics: getChartAnalyticsMock,
}))

vi.mock('@/lib/utils', () => ({
  generateHash: generateHashMock,
}))

vi.mock('@/lib/user-preferences', () => ({
  readClientCurrencyPreference: readClientCurrencyPreferenceMock,
  readClientInflationAdjustedPreference:
    readClientInflationAdjustedPreferenceMock,
}))

async function importRoute() {
  const { Route } = await import('./entities.$cui')

  return Route as unknown as {
    beforeLoad: (input: Record<string, unknown>) => void
    pendingComponent: unknown
    head: (input: Record<string, unknown>) => unknown
    headers: (input: Record<string, unknown>) => Record<string, string>
    loader: (input: Record<string, unknown>) => Promise<{
      ssrBootstrapStatus: 'complete' | 'timed-out' | 'cancelled'
      entityPageBootstrap: {
        executionContext: Record<string, unknown>
        exactQueryInputs: {
          entityDetails: Record<string, unknown>
          entityExecutionLineItems: Record<string, unknown>
        }
        loaderPayload: {
          entitySeoSnapshot: Record<string, unknown>
          ssrEntityDetailsParams: Record<string, unknown>
          ssrEntityExecutionLineItemsParams?: Record<string, unknown>
        }
        queryPlan: {
          blocking: ReadonlyArray<Record<string, unknown>>
          backgroundPrefetch: ReadonlyArray<Record<string, unknown>>
          clientOnly: ReadonlyArray<Record<string, unknown>>
        }
      }
      ssrSettings: {
        currency: string
        inflationAdjusted: boolean
      }
      forcedOverrides: Record<string, unknown>
    }>
  }
}

function createEntityDetailsData(overrides: Record<string, unknown> = {}) {
  return {
    cui: '4305857',
    name: 'TEST ENTITY',
    entity_type: 'admin_municipality',
    default_report_type: 'DETAILED',
    is_uat: true,
    uat: {
      county_name: 'Cluj',
      population: 123456,
    },
    totalIncome: 10,
    totalExpenses: 9,
    budgetBalance: 1,
    executionLineItems: {
      nodes: [
        {
          account_category: 'vn',
          amount: 100,
          functionalClassification: {
            functional_code: '65.02',
          },
        },
      ],
    },
    ...overrides,
  }
}

describe('entities route', () => {
  beforeEach(() => {
    deployment.native = false
    vi.resetModules()
    routeStub.mockClear()
    createIsomorphicFnMock.mockClear()
    getRequestUrlMock.mockReset()
    entityDetailsQueryOptionsMock.mockReset()
    entityExecutionLineItemsQueryOptionsMock.mockReset()
    buildEntityRouteHeadMock.mockReset()
    geoJsonQueryOptionsMock.mockReset()
    heatmapUATQueryOptionsMock.mockReset()
    heatmapJudetQueryOptionsMock.mockReset()
    getTopFunctionalGroupCodesMock.mockReset()
    getChartAnalyticsMock.mockReset()
    generateHashMock.mockReset()
    readClientCurrencyPreferenceMock.mockReset()
    readClientInflationAdjustedPreferenceMock.mockReset()
    createPublicPageCacheHeadersMock.mockClear()
    createNoStoreHeadersMock.mockClear()
    setResponseStatusMock.mockClear()
    ownPagesMock.mockReset().mockResolvedValue(NO_OWN_PAGE)

    delete (globalThis as { window?: unknown }).window

    getRequestUrlMock.mockReturnValue(
      new URL('https://transparenta.eu/entities/4305857'),
    )
    entityDetailsQueryOptionsMock.mockImplementation((input) => ({
      queryKey: ['entity-details', input],
    }))
    entityExecutionLineItemsQueryOptionsMock.mockImplementation((input) => ({
      queryKey: ['entity-line-items', input],
    }))
    buildEntityRouteHeadMock.mockReturnValue({ meta: [] })
    geoJsonQueryOptionsMock.mockImplementation((mapViewType) => ({
      queryKey: ['geo-json', mapViewType],
    }))
    heatmapUATQueryOptionsMock.mockImplementation((filters) => ({
      queryKey: ['heatmap-uat', filters],
    }))
    heatmapJudetQueryOptionsMock.mockImplementation((filters) => ({
      queryKey: ['heatmap-judet', filters],
    }))
    getTopFunctionalGroupCodesMock.mockReturnValue(['65'])
    generateHashMock.mockReturnValue('hash-123')
    readClientCurrencyPreferenceMock.mockReturnValue(null)
    readClientInflationAdjustedPreferenceMock.mockReturnValue(null)
  })

  it('redirects legacy GDP links before loading the entity', async () => {
    const route = await importRoute()
    const params = { cui: '4305857' }
    const search = { normalization: 'percent_gdp', year: 2025, currency: 'EUR', view: 'profile' }
    expect(() => route.beforeLoad({
      params,
      search,
      location: { search, hash: 'details' },
    })).toThrow(expect.objectContaining({
      options: {
        to: '/entities/$cui',
        params,
        search: { ...search, normalization: 'total' },
        hash: 'details',
        replace: true,
        statusCode: 302,
      },
    }))
    expect(entityDetailsQueryOptionsMock).not.toHaveBeenCalled()
    expect(() => route.beforeLoad({ params, search: { normalization: 'per_capita' } })).not.toThrow()
  })

  it('advertises the budget image on a legacy view the page renders as the budget (review of Task 3, #6)', async () => {
    const route = await importRoute()
    const loaderData = { entityPageBootstrap: { loaderPayload: { entitySeoSnapshot: { cui: '4305857' } } } }
    buildEntityRouteHeadMock.mockClear()
    route.head({ params: { cui: '4305857' }, match: { search: { view: 'ranking' }, context: { locale: 'ro' }, loaderData } })
    expect(buildEntityRouteHeadMock).toHaveBeenCalledWith(expect.objectContaining({ showsBudget: true }))
  })

  it('uses the shared entity SEO builder for entities metadata', async () => {
    const route = await importRoute()
    const loaderData = {
      entityPageBootstrap: {
        loaderPayload: {
          entitySeoSnapshot: {
            cui: '4305857',
          },
          ssrEntityDetailsParams: {
            cui: '4305857',
          },
        },
      },
    }

    route.head({
      params: { cui: '4305857' },
      match: {
        search: { lang: 'en' },
        context: { locale: 'en', siteUrl: 'https://transparenta.eu' },
        loaderData,
      },
    })

    expect(buildEntityRouteHeadMock).toHaveBeenCalledWith({
      contract: {
        cui: '4305857',
        routePolicy: expect.objectContaining({
          routeId: 'entities',
          canonicalPathname: '/entities/4305857',
        }),
        seoSnapshot: loaderData.entityPageBootstrap.loaderPayload.entitySeoSnapshot,
        requestOrigin: 'https://transparenta.eu',
        localeSearchContext: { lang: 'en' },
      },
      locale: 'en',
      showsBudget: true,
      // `lang` alone is the page itself, not a view-state variant (D1).
      isStateVariant: false,
      // Whether the address names a period decides what the picture may show.
      search: { lang: 'en' },
    })

    route.head({
      params: { cui: '4305857' },
      match: { search: { lang: 'en', year: 2023 }, context: { locale: 'en' }, loaderData },
    })
    expect(buildEntityRouteHeadMock).toHaveBeenLastCalledWith(expect.objectContaining({ isStateVariant: true }))
  })

  it('adds no head of its own to a not-found match, as the server renders it', async () => {
    const route = await importRoute()

    expect(route.head({ params: { cui: '999999991' }, match: { search: {}, context: { locale: 'ro' }, loaderData: undefined } })).toEqual({})
    expect(buildEntityRouteHeadMock).not.toHaveBeenCalled()
  })

  it('returns the shared bootstrap payload without old map warmups', async () => {
    const ensureQueryData = vi.fn().mockResolvedValue(undefined)
    const prefetchQuery = vi.fn().mockResolvedValue(undefined)
    const getQueryData = vi.fn().mockReturnValue(
      createEntityDetailsData({
        cui: '4267117',
        entity_type: 'admin_county_council',
      }),
    )
    const route = await importRoute()
    const loaderResult = await route.loader({
      context: {
        queryClient: {
          ensureQueryData,
          prefetchQuery,
          getQueryData,
          getQueryState: () => undefined,
        },
      },
      params: { cui: '4267117' },
      location: {
        search: {
          view: 'map',
          year: 2024,
          report_type: 'DETAILED',
          normalization: 'per_capita',
        },
      },
    })

    expect(loaderResult.entityPageBootstrap).toMatchObject({
      executionContext: {
        routeId: 'entities',
        cui: '4267117',
        activeView: 'main-info',
        year: 2024,
        reportType: 'DETAILED',
        effectiveReportType: 'DETAILED',
        publicSettings: {
          normalization: 'per_capita',
          currency: 'RON',
          inflationAdjusted: false,
          showPeriodGrowth: false,
        },
      },
      exactQueryInputs: {
        entityDetails: expect.objectContaining({
          cui: '4267117',
          reportType: 'DETAILED',
          normalization: 'per_capita',
          currency: 'RON',
          inflation_adjusted: false,
        }),
        entityExecutionLineItems: expect.objectContaining({
          cui: '4267117',
          reportType: 'DETAILED',
          normalization: 'per_capita',
          currency: 'RON',
          inflation_adjusted: false,
        }),
      },
      queryPlan: {
        blocking: [
          expect.objectContaining({
            id: 'entity-details',
            executionClass: 'blocking',
          }),
        ],
        backgroundPrefetch: [],
        clientOnly: [],
      },
      loaderPayload: {
        entitySeoSnapshot: expect.objectContaining({
          cui: '4267117',
        }),
        ssrEntityDetailsParams: expect.objectContaining({
          cui: '4267117',
        }),
      },
    })
    expect(loaderResult.entityPageBootstrap.loaderPayload.ssrEntityDetailsParams).toEqual(
      loaderResult.entityPageBootstrap.exactQueryInputs.entityDetails,
    )
    expect(
      loaderResult.entityPageBootstrap.loaderPayload
        .ssrEntityExecutionLineItemsParams,
    ).toEqual(
      loaderResult.entityPageBootstrap.exactQueryInputs.entityExecutionLineItems,
    )
    expect(loaderResult.entityPageBootstrap.loaderPayload.entitySeoSnapshot).toMatchObject({
      cui: '4267117',
      name: 'TEST ENTITY',
      entityType: 'admin_county_council',
      filterContext: {
        year: 2024,
        period: 'YEAR',
        reportType: 'DETAILED',
        normalization: 'per_capita',
        currency: 'RON',
        inflationAdjusted: false,
        showPeriodGrowth: false,
      },
    })
    expect(ensureQueryData).toHaveBeenCalledTimes(1)
    expect(prefetchQuery).not.toHaveBeenCalled()
    expect(geoJsonQueryOptionsMock).not.toHaveBeenCalled()
    expect(heatmapJudetQueryOptionsMock).not.toHaveBeenCalled()
  })

  it('resolves omitted report_type from the entity default before exposing SSR params', async () => {
    const ensureQueryData = vi.fn().mockResolvedValue(undefined)
    const prefetchQuery = vi.fn().mockResolvedValue(undefined)
    const getQueryData = vi.fn().mockReturnValue(
      createEntityDetailsData({
        cui: '4266324',
        default_report_type: 'DETAILED',
      }),
    )
    const route = await importRoute()

    const loaderResult = await route.loader({
      context: {
        queryClient: {
          ensureQueryData,
          prefetchQuery,
          getQueryData,
          getQueryState: () => undefined,
        },
      },
      params: { cui: '4266324' },
      location: {
        search: {
          year: 2025,
        },
      },
    })

    expect(loaderResult.entityPageBootstrap.executionContext).toMatchObject({
      cui: '4266324',
      reportType: undefined,
      effectiveReportType: 'DETAILED',
    })
    expect(loaderResult.entityPageBootstrap.exactQueryInputs).toMatchObject({
      entityDetails: {
        cui: '4266324',
        reportType: 'DETAILED',
        mainCreditorCui: undefined,
      },
      entityExecutionLineItems: {
        cui: '4266324',
        reportType: 'DETAILED',
        mainCreditorCui: undefined,
      },
    })
    expect(
      loaderResult.entityPageBootstrap.loaderPayload.ssrEntityDetailsParams,
    ).toEqual(loaderResult.entityPageBootstrap.exactQueryInputs.entityDetails)
    expect(
      loaderResult.entityPageBootstrap.loaderPayload
        .ssrEntityExecutionLineItemsParams,
    ).toEqual(
      loaderResult.entityPageBootstrap.exactQueryInputs.entityExecutionLineItems,
    )
    expect(ensureQueryData).toHaveBeenCalledTimes(2)
    expect(entityDetailsQueryOptionsMock).toHaveBeenCalledWith(
      expect.objectContaining({
        cui: '4266324',
        reportType: undefined,
      }),
    )
    expect(entityDetailsQueryOptionsMock).toHaveBeenCalledWith(
      expect.objectContaining({
        cui: '4266324',
        reportType: 'DETAILED',
      }),
    )
  })

  it('does not run old map warmups during client-side execution', async () => {
    ;(globalThis as { window?: { location: { origin: string } } }).window = {
      location: {
        origin: 'https://client.transparenta.eu',
      },
    }

    const ensureQueryData = vi.fn().mockResolvedValue(undefined)
    const prefetchQuery = vi.fn().mockResolvedValue(undefined)
    const getQueryData = vi.fn().mockReturnValue(
      createEntityDetailsData({
        cui: '12345678',
      }),
    )
    const route = await importRoute()
    const loaderResult = await route.loader({
      context: {
        queryClient: {
          ensureQueryData,
          prefetchQuery,
          getQueryData,
          getQueryState: () => undefined,
        },
      },
      params: { cui: '12345678' },
      location: {
        search: {
          view: 'map',
          year: 2024,
        },
      },
    })

    expect(loaderResult.entityPageBootstrap.queryPlan.clientOnly).toEqual([])
    expect(geoJsonQueryOptionsMock).not.toHaveBeenCalled()
    expect(heatmapUATQueryOptionsMock).not.toHaveBeenCalled()
    expect(prefetchQuery).not.toHaveBeenCalled()
  })

  it('does not run old county map warmups for county councils on the client', async () => {
    ;(globalThis as { window?: { location: { origin: string } } }).window = {
      location: {
        origin: 'https://client.transparenta.eu',
      },
    }

    const ensureQueryData = vi.fn().mockResolvedValue(undefined)
    const prefetchQuery = vi.fn().mockResolvedValue(undefined)
    const getQueryData = vi.fn().mockReturnValue(
      createEntityDetailsData({
        cui: '4267117',
        entity_type: 'admin_county_council',
        is_uat: false,
      }),
    )
    const route = await importRoute()

    const loaderResult = await route.loader({
      context: {
        queryClient: {
          ensureQueryData,
          prefetchQuery,
          getQueryData,
          getQueryState: () => undefined,
        },
      },
      params: { cui: '4267117' },
      location: {
        search: {
          view: 'map',
          year: 2024,
        },
      },
    })

    expect(loaderResult.entityPageBootstrap.queryPlan.clientOnly).toEqual([])
    expect(geoJsonQueryOptionsMock).not.toHaveBeenCalled()
    expect(heatmapJudetQueryOptionsMock).not.toHaveBeenCalled()
    expect(heatmapUATQueryOptionsMock).not.toHaveBeenCalled()
    expect(prefetchQuery).not.toHaveBeenCalled()
  })

  it('does not run old trend warmups for legacy trend URLs', async () => {
    const ensureQueryData = vi.fn().mockResolvedValue(undefined)
    const prefetchQuery = vi.fn().mockResolvedValue(undefined)
    const getQueryData = vi.fn().mockReturnValue(
      createEntityDetailsData({
        cui: '87654321',
      }),
    )
    const route = await importRoute()
    const loaderResult = await route.loader({
      context: {
        queryClient: {
          ensureQueryData,
          prefetchQuery,
          getQueryData,
          getQueryState: () => undefined,
        },
      },
      params: { cui: '87654321' },
      location: {
        search: {
          view: 'income-trends',
          year: 2024,
          report_type: 'DETAILED',
        },
      },
    })

    expect(loaderResult.entityPageBootstrap.queryPlan.backgroundPrefetch).toEqual([])
    expect(generateHashMock).not.toHaveBeenCalled()
    expect(prefetchQuery).not.toHaveBeenCalled()
    expect(geoJsonQueryOptionsMock).not.toHaveBeenCalled()
  })
  it.each(['ins', 'ins-stats'])('bootstraps native %s deep links with canonical identity only', async (view) => {
    deployment.native = true
    const ensureQueryData = vi.fn().mockImplementation((options) => {
      if (options.queryKey[0] !== 'entityIdentity') throw new Error('Unexpected fiscal prerequisite')
      return Promise.resolve({ cui: '4305857', name: 'Entity', uat: null })
    })
    const prefetchQuery = vi.fn()
    const route = await importRoute()
    const result = await route.loader({
      context: { queryClient: { ensureQueryData, prefetchQuery, getQueryData: vi.fn() } },
      params: { cui: '4305857' },
      location: { search: { view, year: 2025, normalization: 'per_capita' } },
    })
    expect(result.entityPageBootstrap).toBeDefined()
    expect(ensureQueryData).toHaveBeenCalledTimes(1)
    expect(ensureQueryData).toHaveBeenCalledWith(expect.objectContaining({ queryKey: ['entityIdentity', '4305857', 2025] }))
    expect(prefetchQuery).not.toHaveBeenCalled()
  })

  it.each([
    { reportType: 'DETAILED', noBudget: false },
    { reportType: 'PRINCIPAL_AGGREGATED', noBudget: false },
    { reportType: 'SECONDARY_AGGREGATED', noBudget: false },
    { reportType: 'DETAILED', noBudget: true },
  ])(
    'reuses $reportType overview (no budget: $noBudget) and hydrates it', async ({ reportType, noBudget }) => {
      const details = vi.fn(async () => createEntityDetailsData({ default_report_type: reportType, ...(noBudget ? {totalIncome: null, totalExpenses: null, budgetBalance: null} : {}) }))
      const lineItems = vi.fn(async () => ({ nodes: [] }))
      entityDetailsQueryOptionsMock.mockImplementation((input) => ({
        queryKey: ['entity-details', input], queryFn: details, staleTime: 300_000,
      }))
      entityExecutionLineItemsQueryOptionsMock.mockImplementation((input) => ({
        queryKey: ['entity-line-items', input], queryFn: lineItems, staleTime: 300_000,
      }))
      const queryClient = new QueryClient()
      const route = await importRoute()
      const result = await route.loader({ context: { queryClient }, params: { cui: '4305857' }, location: { search: { year: 2023 } } })
      expect(details).toHaveBeenCalledTimes(1)
      expect(lineItems).not.toHaveBeenCalled()
      const target = entityDetailsQueryOptionsMock(result.entityPageBootstrap.exactQueryInputs.entityDetails)
      const hydrated = new QueryClient()
      hydrate(hydrated, dehydrate(queryClient))
      await hydrated.ensureQueryData(target)
      expect(details).toHaveBeenCalledTimes(1)
      expect(result.entityPageBootstrap.executionContext.effectiveReportType).toBe(reportType)
      queryClient.clear()
      hydrated.clear()
    },
  )

  it.each([false, true])('preserves source age and a fresher target cache (target exists: %s)', async (targetExists) => {
    const details = vi.fn(async () => createEntityDetailsData())
    entityDetailsQueryOptionsMock.mockImplementation((input) => ({ queryKey: ['entity-details', input], queryFn: details, staleTime: 300_000 }))
    entityExecutionLineItemsQueryOptionsMock.mockImplementation((input) => ({ queryKey: ['entity-line-items', input], queryFn: async () => ({ nodes: [] }) }))
    const queryClient = new QueryClient()
    const sourceTime = Date.now() - 600_000
    const targetTime = Date.now() - 1_000
    const route = await importRoute()
    // Discover the route's real normalized keys, then seed them explicitly.
    const initial = await route.loader({ context: { queryClient }, params: { cui: '4305857' }, location: { search: { year: 2023 } } })
    const targetInput = initial.entityPageBootstrap.exactQueryInputs.entityDetails
    const sourceKey = ['entity-details', { ...targetInput, reportType: undefined }]
    const targetKey = ['entity-details', targetInput]
    queryClient.clear()
    details.mockClear()
    queryClient.setQueryData(sourceKey, createEntityDetailsData({ name: 'Discovery' }), { updatedAt: sourceTime })
    if (targetExists) queryClient.setQueryData(targetKey, createEntityDetailsData({ name: 'Newer' }), { updatedAt: targetTime })
    await route.loader({ context: { queryClient }, params: { cui: '4305857' }, location: { search: { year: 2023 } } })
    expect(details).not.toHaveBeenCalled()
    expect(queryClient.getQueryState(targetKey)?.dataUpdatedAt).toBe(targetExists ? targetTime : sourceTime)
    expect(queryClient.getQueryData(targetKey)).toMatchObject({ name: targetExists ? 'Newer' : 'Discovery' })
    queryClient.clear()
  })

  it('keeps a projection with fresher source data even if it was computed earlier', async () => {
    const details = vi.fn(async () => createEntityDetailsData())
    entityDetailsQueryOptionsMock.mockImplementation((input) => ({
      queryKey: ['entity-details', input], queryFn: details, staleTime: 300_000,
    }))
    const queryClient = new QueryClient()
    const route = await importRoute()
    const input = { context: { queryClient }, params: { cui: '4305857' }, location: { search: { year: 2023 } } }
    const initial = await route.loader(input)
    const targetInput = initial.entityPageBootstrap.exactQueryInputs.entityDetails
    const targetKey = ['entity-details', targetInput]
    const sourceKey = ['entity-details', { ...targetInput, reportType: undefined }]
    const now = Date.now()
    queryClient.setQueryData(sourceKey, createEntityDetailsData({
      name: 'Older source', sourceExpiresAt: now + 100_000,
    }), { updatedAt: now })
    queryClient.setQueryData(targetKey, createEntityDetailsData({
      name: 'Fresher source', sourceExpiresAt: now + 200_000,
    }), { updatedAt: now - 1_000 })

    await route.loader(input)
    expect(queryClient.getQueryData(targetKey)).toMatchObject({ name: 'Fresher source' })
    queryClient.clear()
  })

  it('keeps explicit report type and distinct period, creditor, and normalization requests separate', async () => {
    const details = vi.fn(async (input) => createEntityDetailsData({ default_report_type: input.reportType ?? 'DETAILED' }))
    entityDetailsQueryOptionsMock.mockImplementation((input) => ({ queryKey: ['entity-details', input], queryFn: () => details(input), staleTime: 300_000 }))
    entityExecutionLineItemsQueryOptionsMock.mockImplementation((input) => ({ queryKey: ['entity-line-items', input], queryFn: async () => ({ nodes: [] }) }))
    const queryClient = new QueryClient()
    const route = await importRoute()
    for (const search of [
      { year: 2023 }, { year: 2024 }, { year: 2023, currency: 'EUR' },
      { year: 2023, normalization: 'per_capita' },
      { year: 2023, main_creditor_cui: '12345' },
      { year: 2023, report_type: 'PRINCIPAL_AGGREGATED' },
    ]) {
      await route.loader({ context: { queryClient }, params: { cui: '4305857' }, location: { search } })
    }
    expect(details).toHaveBeenCalledTimes(6)
    expect(details.mock.calls[details.mock.calls.length - 1]?.[0].reportType).toBe('PRINCIPAL_AGGREGATED')
    queryClient.clear()
  })

  it('does not turn an invalidated discovery result into fresh target data', async () => {
    const details = vi.fn(async () => createEntityDetailsData())
    entityDetailsQueryOptionsMock.mockImplementation((input) => ({ queryKey: ['entity-details', input], queryFn: details, staleTime: 300_000 }))
    entityExecutionLineItemsQueryOptionsMock.mockImplementation((input) => ({ queryKey: ['entity-line-items', input], queryFn: async () => ({ nodes: [] }) }))
    const queryClient = new QueryClient()
    const route = await importRoute()
    const request = { context: { queryClient }, params: { cui: '4305857' }, location: { search: { year: 2023 } } }
    const initial = await route.loader(request)
    const targetInput = initial.entityPageBootstrap.exactQueryInputs.entityDetails
    const sourceKey = ['entity-details', { ...targetInput, reportType: undefined }]
    queryClient.removeQueries({ queryKey: ['entity-details', targetInput], exact: true })
    await queryClient.invalidateQueries({ queryKey: sourceKey, exact: true, refetchType: 'none' })
    details.mockClear()
    await route.loader(request)
    expect(details).toHaveBeenCalledTimes(1)
    queryClient.clear()
  })

  it('declares the entity page skeleton as its pending component', async () => {
    const route = await importRoute()

    // The router only arms the pending timer when the eager route options
    // carry a pending component; moving it to the lazy file would silently
    // disable the skeleton on client-side navigations.
    expect(route.pendingComponent).toBe(entityPagePendingMock)
  })

  describe('SSR deadline', () => {
    afterEach(() => {
      vi.unstubAllEnvs()
    })

    function createRequest(queryClient: unknown) {
      return {
        context: { queryClient },
        params: { cui: '4305857' },
        location: { search: { year: 2023, report_type: 'DETAILED' } },
        abortController: new AbortController(),
      }
    }

    it('marks a completed bootstrap and keeps the public cache headers', async () => {
      const route = await importRoute()
      const loaderData = await route.loader(
        createRequest({
          ensureQueryData: vi.fn().mockResolvedValue(undefined),
          getQueryData: vi.fn().mockReturnValue(createEntityDetailsData()),
          getQueryState: () => undefined,
        }),
      )

      expect(loaderData.ssrBootstrapStatus).toBe('complete')
      expect(loaderData.entityPageBootstrap.loaderPayload.entitySeoSnapshot).toMatchObject({
        name: 'TEST ENTITY',
      })
      expect(setResponseStatusMock).not.toHaveBeenCalled()
      route.headers({ loaderData })
      expect(createPublicPageCacheHeadersMock).toHaveBeenCalled()
      expect(createNoStoreHeadersMock).not.toHaveBeenCalled()
    })

    it('answers 404 when the API says there is no such entity', async () => {
      const route = await importRoute()

      await expect(
        route.loader(
          createRequest({
            ensureQueryData: vi.fn().mockResolvedValue(null),
            getQueryData: vi.fn().mockReturnValue(null),
            getQueryState: () => undefined,
          }),
        ),
      ).rejects.toMatchObject({ isNotFound: true })
      expect(setResponseStatusMock).not.toHaveBeenCalled()
    })

    it.each([
      ['the budget view', false, { year: 2023, lang: 'en' }],
      ['the native INS view', true, { view: 'ins', lang: 'en' }],
    ])('moves a code that is no institution to its own page, from %s', async (_view, native, search) => {
      deployment.native = native
      ownPagesMock.mockResolvedValue({ ...NO_OWN_PAGE, company: { cui: '123' } })
      const route = await importRoute()
      const queryClient = { ensureQueryData: vi.fn().mockResolvedValue(null), getQueryData: vi.fn().mockReturnValue(null), getQueryState: () => undefined }

      await expect(route.loader({ context: { queryClient }, params: { cui: '123' }, location: { search }, abortController: new AbortController() })).rejects.toMatchObject({
        options: { to: '/companies/$cui', params: { cui: '123' }, search: { lang: 'en' }, statusCode: 301 },
      })
    })

    it.each([
      ['its pages', () => undefined],
      ['its purchases', () => ownPagesMock.mockResolvedValueOnce(NO_OWN_PAGE)],
    ])('serves the 503 shell, never a 404, when %s are not known in time', async (_read, before) => {
      vi.stubEnv('ENTITY_PAGE_SSR_DEADLINE_MS', '50')
      ownPagesMock.mockImplementation(() => new Promise(() => {}))
      before()
      const route = await importRoute()

      const loaderData = await route.loader(
        createRequest({ ensureQueryData: vi.fn().mockResolvedValue(null), getQueryData: vi.fn().mockReturnValue(null), getQueryState: () => undefined }),
      )

      expect(loaderData.ssrBootstrapStatus).toBe('timed-out')
      expect(setResponseStatusMock).toHaveBeenCalledWith(503)
      expect(ownPagesMock.mock.lastCall?.[2]?.signal.aborted).toBe(true)
    })

    it('never turns a failed read of the own page into a 404', async () => {
      vi.stubEnv('DEV', false)
      ownPagesMock.mockRejectedValue(new Error('API down'))
      const route = await importRoute()
      const queryClient = { ensureQueryData: vi.fn().mockResolvedValue(null), getQueryData: vi.fn().mockReturnValue(null), getQueryState: () => undefined }

      await expect(route.loader(createRequest(queryClient))).rejects.toThrow('API down')
    })

    it('never turns a failed read into a 404: it stays an error', async () => {
      vi.stubEnv('DEV', false)
      const route = await importRoute()

      const outcome = route.loader(
        createRequest({
          ensureQueryData: vi.fn().mockRejectedValue(new Error('API down')),
          getQueryData: vi.fn().mockReturnValue(undefined),
          getQueryState: () => undefined,
        }),
      )

      await expect(outcome).rejects.toThrow('API down')
      await expect(outcome).rejects.not.toMatchObject({ isNotFound: true })
    })

    it('answers 404 on the native INS view for the API null', async () => {
      deployment.native = true
      const route = await importRoute()
      const queryClient = { ensureQueryData: vi.fn().mockResolvedValue(null), getQueryData: vi.fn(), getQueryState: () => undefined }

      await expect(
        route.loader({ context: { queryClient }, params: { cui: '999999991' }, location: { search: { view: 'ins' } }, abortController: new AbortController() }),
      ).rejects.toMatchObject({ isNotFound: true })
    })

    it('gives each entity one address: no CUI is a 404 before any read, other spellings move to the digits', async () => {
      const route = await importRoute()
      const search = { year: 2023 }

      expect(() => route.beforeLoad({ params: { cui: 'abc' }, search, location: { search, hash: '' } })).toThrow(expect.objectContaining({ isNotFound: true }))
      expect(() => route.beforeLoad({ params: { cui: '1<b>' }, search, location: { search, hash: '' } })).toThrow(expect.objectContaining({ isNotFound: true }))
      expect(() => route.beforeLoad({ params: { cui: 'RO04267117' }, search, location: { search, hash: '' } })).toThrow(expect.objectContaining({
        options: expect.objectContaining({ params: { cui: '4267117' }, search, statusCode: 301 }),
      }))
      expect(() => route.beforeLoad({ params: { cui: '4267117' }, search, location: { search, hash: '' } })).not.toThrow()
    })

    it('names the native INS view from the entity identity', async () => {
      deployment.native = true
      const route = await importRoute()
      const loaderFor = (identity: Record<string, unknown>, cui: string) =>
        route.loader({
          context: { queryClient: { ensureQueryData: vi.fn().mockResolvedValue(identity), getQueryData: vi.fn(), getQueryState: () => undefined } },
          params: { cui },
          location: { search: { view: 'ins' } },
        })

      const named = await loaderFor({ cui: '4305857', name: 'MUNICIPIUL CLUJ-NAPOCA', uat: { county_name: 'CLUJ' } }, '4305857')
      expect(named.entityPageBootstrap.loaderPayload.entitySeoSnapshot).toMatchObject({ name: 'MUNICIPIUL CLUJ-NAPOCA', countyName: 'CLUJ' })
      expect(named.entityPageBootstrap.loaderPayload.entitySeoSnapshot).not.toHaveProperty('townHall')
      // A town hall's title names its county on this view too.
      const hall = await loaderFor({ cui: '5182159', name: 'COMUNA IZVOARELE', is_uat: true, uat: { county_name: 'GIURGIU' } }, '5182159')
      expect(hall.entityPageBootstrap.loaderPayload.entitySeoSnapshot).toMatchObject({ townHall: true, countyName: 'GIURGIU' })
    })

    it('opts an errored match (no loader data) out of caching', async () => {
      const route = await importRoute()

      route.headers({ loaderData: undefined })

      expect(createNoStoreHeadersMock).toHaveBeenCalled()
      expect(createPublicPageCacheHeadersMock).not.toHaveBeenCalled()
    })

    it('gives up recoverably when the cache cancels the fetch under a client reload', async () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
      const route = await importRoute()

      const loaderData = await route.loader(
        createRequest({
          ensureQueryData: vi.fn().mockRejectedValue(new CancelledError({ revert: true })),
          getQueryData: vi.fn().mockReturnValue(undefined),
          getQueryState: () => undefined,
        }),
      )

      // Not `complete`: a cached nameless payload would keep the placeholder
      // head on every return to the page.
      expect(loaderData.ssrBootstrapStatus).toBe('cancelled')
      expect(setResponseStatusMock).not.toHaveBeenCalled()
      expect(loaderData.entityPageBootstrap.loaderPayload.entitySeoSnapshot).not.toHaveProperty(
        'name',
      )
      // Not the DEV "prefetch failed" fallback: a cancellation is not a failure.
      expect(warn).not.toHaveBeenCalled()
      warn.mockRestore()
    })

    it('serves the shell past the deadline as a 503, drops the query and opts out of caching', async () => {
      vi.stubEnv('ENTITY_PAGE_SSR_DEADLINE_MS', '20')
      const cancelQueries = vi.fn().mockResolvedValue(undefined)
      const removeQueries = vi.fn()
      const route = await importRoute()
      const startedAt = Date.now()

      const loaderData = await route.loader(
        createRequest({
          ensureQueryData: vi.fn(() => new Promise(() => {})),
          getQueryData: vi.fn().mockReturnValue(undefined),
          getQueryState: () => undefined,
          cancelQueries,
          removeQueries,
        }),
      )

      expect(Date.now() - startedAt).toBeLessThan(1_000)
      expect(loaderData.ssrBootstrapStatus).toBe('timed-out')
      expect(loaderData.entityPageBootstrap.loaderPayload.entitySeoSnapshot).toMatchObject({
        cui: '4305857',
        filterContext: { year: 2023 },
      })
      expect(loaderData.entityPageBootstrap.loaderPayload.entitySeoSnapshot).not.toHaveProperty(
        'name',
      )
      expect(loaderData.entityPageBootstrap.loaderPayload.ssrEntityDetailsParams).toEqual(
        loaderData.entityPageBootstrap.exactQueryInputs.entityDetails,
      )
      const abandonedFilter = {
        queryKey: [
          'entity-details',
          loaderData.entityPageBootstrap.exactQueryInputs.entityDetails,
        ],
        exact: true,
      }
      expect(cancelQueries).toHaveBeenCalledWith(abandonedFilter)
      expect(removeQueries).toHaveBeenCalledWith(abandonedFilter)
      // Crawlers and link unfurlers treat the placeholder head as temporary.
      expect(setResponseStatusMock).toHaveBeenCalledWith(503)

      createPublicPageCacheHeadersMock.mockClear()
      expect(route.headers({ loaderData })).toEqual({
        'Cache-Control': 'no-store',
        'Retry-After': '5',
      })
      expect(createPublicPageCacheHeadersMock).not.toHaveBeenCalled()
    })

    it('waits for the query on the client, where the pending component covers it', async () => {
      vi.stubEnv('ENTITY_PAGE_SSR_DEADLINE_MS', '20')
      ;(globalThis as { window?: unknown }).window = {
        location: { origin: 'https://transparenta.eu' },
      }
      const route = await importRoute()
      const ensureQueryData = vi.fn(
        () => new Promise((resolve) => setTimeout(() => resolve(undefined), 60)),
      )

      const loaderData = await route.loader(
        createRequest({
          ensureQueryData,
          getQueryData: vi.fn().mockReturnValue(createEntityDetailsData()),
          getQueryState: () => undefined,
        }),
      )

      expect(loaderData.ssrBootstrapStatus).toBe('complete')
      expect(loaderData.entityPageBootstrap.loaderPayload.entitySeoSnapshot).toMatchObject({
        name: 'TEST ENTITY',
      })
      delete (globalThis as { window?: unknown }).window
    })

    it('applies the deadline to the native INS identity prefetch', async () => {
      vi.stubEnv('ENTITY_PAGE_SSR_DEADLINE_MS', '20')
      deployment.native = true
      const cancelQueries = vi.fn().mockResolvedValue(undefined)
      const removeQueries = vi.fn()
      const route = await importRoute()

      const loaderData = await route.loader({
        context: {
          queryClient: {
            ensureQueryData: vi.fn(() => new Promise(() => {})),
            getQueryData: vi.fn(),
            getQueryState: () => undefined,
            cancelQueries,
            removeQueries,
          },
        },
        params: { cui: '4305857' },
        location: { search: { view: 'ins', year: 2023 } },
      })

      expect(loaderData.ssrBootstrapStatus).toBe('timed-out')
      const abandonedFilter = {
        queryKey: ['entityIdentity', '4305857', 2023],
        exact: true,
      }
      expect(cancelQueries).toHaveBeenCalledWith(abandonedFilter)
      expect(removeQueries).toHaveBeenCalledWith(abandonedFilter)
      expect(setResponseStatusMock).toHaveBeenCalledWith(503)
    })
  })

})
