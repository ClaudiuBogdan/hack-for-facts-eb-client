import { QueryClient, dehydrate, queryOptions } from '@tanstack/react-query'
import { describe, expect, it, vi } from 'vitest'
import type { EntityDetailsData } from '@/lib/api/entities'
import { resolveEntityPageQueryInputs } from '../request/entity-page-query-inputs'
import type { EntityPageExecutionContext } from '../types'
import {
  buildEntityPageSeoSnapshot,
  buildEntityPageSeoSnapshotBase,
  type EntityPageBootstrapDependencies,
  runEntityPageBlockingBootstrap,
  runEntityPageBootstrapWithinDeadline,
} from './entity-page-bootstrap'

function createExecutionContext(): EntityPageExecutionContext {
  return {
    routeId: 'primarie',
    cui: '4267117',
    lang: 'ro',
    period: 'MONTH',
    year: 2024,
    month: '03',
    reportType: 'COMMITMENT_DETAILED',
    effectiveReportType: 'COMMITMENT_PRINCIPAL_AGGREGATED',
    mainCreditorCui: '1234567',
    activeView: 'overview',
    publicSettings: {
      normalization: 'per_capita',
      currency: 'EUR',
      inflationAdjusted: true,
      showPeriodGrowth: true,
    },
  }
}

function createEntityDetails(): EntityDetailsData {
  return {
    cui: '4267117',
    name: 'Consiliul Judetean Test',
    default_report_type: 'PRINCIPAL_AGGREGATED',
    entity_type: 'admin_county_council',
    is_uat: false,
    is_territorial_executive: true,
    uat: {
      county_name: 'Cluj',
      population: 700000,
    },
    totalIncome: 1234567,
    totalExpenses: 1200000,
    budgetBalance: 34567,
    latestCompleteYear: 2025,
  }
}

function createBootstrapDependencies(params: {
  readonly entityDetails: EntityDetailsData
  readonly entityExecutionLineItems?: { readonly nodes: readonly [] }
}) {
  const entityDetailsQueryFn = vi.fn(async () => params.entityDetails)
  const entityExecutionLineItemsQueryFn = vi.fn(
    async () => params.entityExecutionLineItems ?? { nodes: [] as const },
  )

  return {
    entityDetailsQueryFn,
    entityExecutionLineItemsQueryFn,
    dependencies: {
      createEntityDetailsQueryOptions: (queryParams: unknown) =>
        queryOptions({
          queryKey: ['test', 'entityDetails', queryParams] as const,
          queryFn: entityDetailsQueryFn,
        }),
      createEntityExecutionLineItemsQueryOptions: (queryParams: unknown) =>
        queryOptions({
          queryKey: ['test', 'entityExecutionLineItems', queryParams] as const,
          queryFn: entityExecutionLineItemsQueryFn,
        }),
    } as unknown as EntityPageBootstrapDependencies,
  }
}

describe('entity-page-bootstrap', () => {
  it('runs the requested blocking queries and returns the shared payload shape', async () => {
    const executionContext = createExecutionContext()
    const exactQueryInputs = resolveEntityPageQueryInputs({ context: executionContext })
    const queryClient = new QueryClient()
    const entityDetails = createEntityDetails()
    const harness = createBootstrapDependencies({
      entityDetails,
      entityExecutionLineItems: { nodes: [] },
    })

    const result = await runEntityPageBlockingBootstrap(
      {
        queryClient,
        executionContext,
        exactQueryInputs,
        blockingQueryIds: ['entityDetails', 'entityExecutionLineItems'],
      },
      harness.dependencies,
    )

    expect(harness.entityDetailsQueryFn).toHaveBeenCalledOnce()
    expect(harness.entityExecutionLineItemsQueryFn).toHaveBeenCalledOnce()
    expect(result.entityDetails).toStrictEqual(entityDetails)
    expect(result.payload).toStrictEqual({
      entitySeoSnapshot: {
        cui: '4267117',
        name: 'Consiliul Judetean Test',
        entityType: 'admin_county_council',
        defaultReportType: 'PRINCIPAL_AGGREGATED',
        countyName: 'Cluj',
        population: 700000,
        totalIncome: 1234567,
        totalExpenses: 1200000,
        budgetBalance: 34567,
        latestCompleteYear: 2025,
        filterContext: {
          year: 2024,
          period: 'MONTH',
          month: '03',
          quarter: undefined,
          reportType: 'COMMITMENT_DETAILED',
          mainCreditorCui: '1234567',
          normalization: 'per_capita',
          currency: 'EUR',
          inflationAdjusted: true, // The native API applies the requested CPI settings.
          showPeriodGrowth: true,
          lang: 'ro',
        },
      },
      ssrEntityDetailsParams: exactQueryInputs.entityDetails,
      ssrEntityExecutionLineItemsParams: exactQueryInputs.entityExecutionLineItems,
    })
  })

  it('builds the SEO snapshot from entity details and falls back to the base snapshot', () => {
    const executionContext = createExecutionContext()
    const baseSnapshot = buildEntityPageSeoSnapshotBase({ executionContext })
    const entityDetails = createEntityDetails()

    expect(buildEntityPageSeoSnapshot({
      executionContext,
      entity: entityDetails,
    })).toStrictEqual({
      ...baseSnapshot,
      name: 'Consiliul Judetean Test',
      entityType: 'admin_county_council',
      defaultReportType: 'PRINCIPAL_AGGREGATED',
      countyName: 'Cluj',
      population: 700000,
      totalIncome: 1234567,
      totalExpenses: 1200000,
      budgetBalance: 34567,
      latestCompleteYear: 2025,
    })
    expect(buildEntityPageSeoSnapshot({
      executionContext,
      entity: undefined,
    })).toStrictEqual(baseSnapshot)
  })

  it('says of a town hall that it is one, and nothing of another institution', () => {
    const of = (is_uat: boolean) => buildEntityPageSeoSnapshot({ executionContext: createExecutionContext(), entity: { ...createEntityDetails(), is_uat } })
    expect(of(true)).toMatchObject({ townHall: true })
    expect(of(false)).not.toHaveProperty('townHall')
  })

  it("carries the institution's own report only where the view shows another", () => {
    const own = (entity_report_type?: 'DETAILED' | 'PRINCIPAL_AGGREGATED') => buildEntityPageSeoSnapshot({ executionContext: createExecutionContext(), entity: { ...createEntityDetails(), entity_report_type } })
    expect(own('DETAILED')).toMatchObject({ defaultReportType: 'PRINCIPAL_AGGREGATED', ownReportType: 'DETAILED' })
    expect(own('PRINCIPAL_AGGREGATED')).not.toHaveProperty('ownReportType')
    expect(own()).not.toHaveProperty('ownReportType')
  })

  it('carries that no institution stands above only when it is known', () => {
    const of = (stands_alone?: true) => buildEntityPageSeoSnapshot({ executionContext: createExecutionContext(), entity: { ...createEntityDetails(), stands_alone } })
    expect(of(true).standsAlone).toBe(true)
    expect(of()).not.toHaveProperty('standsAlone')
  })

  it('returns SSR placeholder params consistently regardless of blocking query selection', async () => {
    const executionContext = createExecutionContext()
    const exactQueryInputs = resolveEntityPageQueryInputs({ context: executionContext })
    const detailsOnlyQueryClient = new QueryClient()
    const withLineItemsQueryClient = new QueryClient()
    const entityDetails = createEntityDetails()
    const detailsOnlyHarness = createBootstrapDependencies({
      entityDetails,
      entityExecutionLineItems: { nodes: [] },
    })
    const withLineItemsHarness = createBootstrapDependencies({
      entityDetails,
      entityExecutionLineItems: { nodes: [] },
    })

    const detailsOnlyResult = await runEntityPageBlockingBootstrap(
      {
        queryClient: detailsOnlyQueryClient,
        executionContext,
        exactQueryInputs,
        blockingQueryIds: ['entityDetails'],
      },
      detailsOnlyHarness.dependencies,
    )
    const withLineItemsResult = await runEntityPageBlockingBootstrap(
      {
        queryClient: withLineItemsQueryClient,
        executionContext,
        exactQueryInputs,
        blockingQueryIds: ['entityDetails', 'entityExecutionLineItems'],
      },
      withLineItemsHarness.dependencies,
    )

    expect(detailsOnlyHarness.entityDetailsQueryFn).toHaveBeenCalledOnce()
    expect(detailsOnlyHarness.entityExecutionLineItemsQueryFn).not.toHaveBeenCalled()
    expect(withLineItemsHarness.entityDetailsQueryFn).toHaveBeenCalledOnce()
    expect(withLineItemsHarness.entityExecutionLineItemsQueryFn).toHaveBeenCalledOnce()
    expect(detailsOnlyResult.payload.ssrEntityDetailsParams).toStrictEqual(
      exactQueryInputs.entityDetails,
    )
    expect(detailsOnlyResult.payload.ssrEntityExecutionLineItemsParams).toStrictEqual(
      exactQueryInputs.entityExecutionLineItems,
    )
    expect(withLineItemsResult.payload.ssrEntityDetailsParams).toStrictEqual(
      detailsOnlyResult.payload.ssrEntityDetailsParams,
    )
    expect(withLineItemsResult.payload.ssrEntityExecutionLineItemsParams).toStrictEqual(
      detailsOnlyResult.payload.ssrEntityExecutionLineItemsParams,
    )
  })
})

describe('runEntityPageBootstrapWithinDeadline', () => {
  it('completes with the blocking bootstrap result when the queries are fast', async () => {
    const executionContext = createExecutionContext()
    const exactQueryInputs = resolveEntityPageQueryInputs({ context: executionContext })
    const queryClient = new QueryClient()
    const harness = createBootstrapDependencies({ entityDetails: createEntityDetails() })

    const outcome = await runEntityPageBootstrapWithinDeadline(
      {
        queryClient,
        executionContext,
        exactQueryInputs,
        deadline: { deadlineMs: 1_000, startedAt: Date.now(), now: Date.now },
      },
      harness.dependencies,
    )

    expect(outcome.status).toBe('complete')
    if (outcome.status !== 'complete') throw new Error('unreachable')
    expect(outcome.result.entityDetails).toStrictEqual(createEntityDetails())
    expect(outcome.result.payload.entitySeoSnapshot.name).toBe('Consiliul Judetean Test')
  })

  it('behaves like the blocking bootstrap without a deadline', async () => {
    const executionContext = createExecutionContext()
    const exactQueryInputs = resolveEntityPageQueryInputs({ context: executionContext })
    const queryClient = new QueryClient()
    const harness = createBootstrapDependencies({ entityDetails: createEntityDetails() })

    const outcome = await runEntityPageBootstrapWithinDeadline(
      { queryClient, executionContext, exactQueryInputs },
      harness.dependencies,
    )
    const direct = await runEntityPageBlockingBootstrap(
      { queryClient, executionContext, exactQueryInputs },
      harness.dependencies,
    )

    expect(outcome).toStrictEqual({ status: 'complete', result: direct })
  })

  it('keeps the entity that arrived when only its budget lines are late, and drops their query', async () => {
    const executionContext = createExecutionContext()
    const exactQueryInputs = resolveEntityPageQueryInputs({ context: executionContext })
    const queryClient = new QueryClient()
    const { dependencies } = createBootstrapDependencies({ entityDetails: createEntityDetails() })
    const lineItemsKey = ['test', 'late-line-items']

    const outcome = await runEntityPageBootstrapWithinDeadline(
      {
        queryClient,
        executionContext,
        exactQueryInputs,
        blockingQueryIds: ['entityDetails', 'entityExecutionLineItems'],
        deadline: { deadlineMs: 20, startedAt: Date.now(), now: Date.now },
      },
      {
        ...dependencies,
        createEntityExecutionLineItemsQueryOptions: (() => ({ queryKey: lineItemsKey, queryFn: () => new Promise<never>(() => undefined) })) as never,
      },
    )

    expect(outcome.status).toBe('complete')
    if (outcome.status !== 'complete') throw new Error('unreachable')
    expect(outcome.result.payload.entitySeoSnapshot.name).toBe('Consiliul Judetean Test')
    // The browser reads the lines afresh, never the server's pending promise.
    expect(queryClient.getQueryState(lineItemsKey)).toBeUndefined()
    queryClient.clear()
  })

  it('times out, aborts the blocking fetch and drops the query from the cache', async () => {
    const executionContext = createExecutionContext()
    const exactQueryInputs = resolveEntityPageQueryInputs({ context: executionContext })
    const queryClient = new QueryClient()
    const aborted = vi.fn()
    const entityDetailsQueryFn = vi.fn(
      ({ signal }: { signal: AbortSignal }) =>
        new Promise<never>((_resolve, reject) => {
          signal.addEventListener('abort', () => {
            aborted()
            reject(new Error('aborted'))
          })
        }),
    )
    const dependencies = {
      createEntityDetailsQueryOptions: (queryParams: unknown) =>
        queryOptions({
          queryKey: ['test', 'entityDetails', queryParams] as const,
          queryFn: entityDetailsQueryFn,
        }),
    } as unknown as EntityPageBootstrapDependencies
    const startedAt = Date.now()

    const outcome = await runEntityPageBootstrapWithinDeadline(
      {
        queryClient,
        executionContext,
        exactQueryInputs,
        deadline: { deadlineMs: 20, startedAt, now: Date.now },
      },
      dependencies,
    )

    expect(outcome).toStrictEqual({ status: 'timed-out' })
    expect(Date.now() - startedAt).toBeLessThan(1_000)
    expect(entityDetailsQueryFn).toHaveBeenCalledOnce()
    expect(aborted).toHaveBeenCalledOnce()
    // Not merely idle: a pending query would be dehydrated with its promise
    // and the client would adopt that promise instead of fetching.
    expect(
      queryClient.getQueryState(['test', 'entityDetails', exactQueryInputs.entityDetails]),
    ).toBeUndefined()
    // What the router's query integration would stream to the client.
    expect(
      dehydrate(queryClient, { shouldDehydrateQuery: () => true }).queries,
    ).toHaveLength(0)
    queryClient.clear()
  })
})
