import { isRedesignOnlyApiDeployment } from '@/lib/api/api-mode'
import { createFileRoute, notFound, redirect } from '@tanstack/react-router'
import {
  ChallengeEntityAnalysisLoadingShell,
} from '@/features/challenges/components/analysis/challenge-entity-analysis-loading-shell'
import type { ChallengeEntityInitialSettings } from '@/features/challenges/components/analysis/challenge-entity-analysis-queries'
import {
  ChallengeEntityAnalysisRouteSearchSchema,
  type ChallengeEntityAnalysisRouteSearch,
} from '@/features/challenges/schemas/challenge-entity-analysis-route-search-schema'
import {
  abandonServerQuery,
  buildEntityPageLoaderPayload,
  createEntityPageSsrDeadline,
  getEntityPageQueryPlan,
  readEntityPageRequestOrigin,
  runEntityPageBootstrapWithinDeadline,
  settleWithinDeadline,
  type EntityPageBlockingQueryId,
  type EntityPageLoaderPayload,
} from '@/features/entities/page-core'
import { resolveEntityPageRouteHeadContract } from '@/features/entities/page-core/seo/entity-page-route-policy'
import { canonicalEntityCui, isEntityBudgetView } from '@/features/entities/lib/entity-page-views'
import { buildEntityRouteHead } from '@/features/entities/seo/entity-share-seo'
import {
  applyPrimarieEntityCanonicalSearchPatch,
  filterPrimarieEntityRedirectSearchPatch,
  hasPrimarieEntityCanonicalSearchPatch,
  resolvePrimarieEntityRouteAdapter,
} from '@/features/entities/page-core/route-adapters/primarie-entity-route-adapter'
import type { EntityDetailsData } from '@/lib/api/entities'
import { createPublicPageCacheHeaders } from '@/lib/http-cache'
import { droppedSearchKeys } from '@/lib/route-contract'
import { markRecordUnread, type RecordUnread } from '@/lib/ssr/page-response'

type PrimarieRouteAdapterResult = ReturnType<typeof resolvePrimarieEntityRouteAdapter>

type EntityPageBootstrapPayload = {
  readonly executionContext: PrimarieRouteAdapterResult['executionContext']
  readonly exactQueryInputs: PrimarieRouteAdapterResult['exactQueryInputs']
  readonly queryPlan: ReturnType<typeof getEntityPageQueryPlan>
  readonly loaderPayload: EntityPageLoaderPayload
}

type PrimarieLoaderData = RecordUnread & {
  readonly entityPageBootstrap: EntityPageBootstrapPayload
  readonly initialSettings: ChallengeEntityInitialSettings
}

const ENTITY_DETAILS_STEP_ID = 'entity-details' as const

/**
 * What only the loader needs: the map preview's definitions (built and parsed
 * when they load), the query options it prefetches. Imported when the route
 * loads rather than with the route tree, which every page loads
 * (docs/route-contracts.md).
 */
function loadLoaderModules() {
  return Promise.all([
    import('@/features/advanced-map-analytics/map-runtime-config'),
    import('@/features/challenges/components/analysis/challenge-entity-public-maps'),
    import('@/features/challenges/components/analysis/challenge-entity-analysis-queries'),
    import('@/hooks/useAdvancedMapAnalyticsSeriesData'),
    import('@/hooks/useGeoJson'),
    import('@/schemas/reporting'),
  ])
}

function createEntityPageBootstrapPayload(
  primarieRoute: PrimarieRouteAdapterResult,
  loaderPayload: EntityPageLoaderPayload,
): EntityPageBootstrapPayload {
  return {
    executionContext: primarieRoute.executionContext,
    exactQueryInputs: primarieRoute.exactQueryInputs,
    queryPlan: getEntityPageQueryPlan({
      context: primarieRoute.executionContext,
    }),
    loaderPayload,
  }
}

function resolveBlockingQueryIds(
  { queryPlan, view }: {
  readonly queryPlan: EntityPageBootstrapPayload['queryPlan']
  readonly view: string | undefined
}): readonly EntityPageBlockingQueryId[] {
  // The procurement view shows no budget line: the page reads them when a view that shows them opens.
  const blockingQueryIds: EntityPageBlockingQueryId[] = view === 'contracts' ? [] : [
    'entityExecutionLineItems',
  ]

  if (queryPlan.blocking.some((step) => step.id === ENTITY_DETAILS_STEP_ID)) {
    blockingQueryIds.unshift('entityDetails')
  }

  return blockingQueryIds
}

function resolvePrimarieHeadLoaderPayload(
  loaderData: PrimarieLoaderData | undefined,
): EntityPageLoaderPayload | undefined {
  // Integration seam until page-core exports a shared head payload helper.
  return loaderData?.entityPageBootstrap.loaderPayload
}

export const Route = createFileRoute('/primarie/$cui/')({
  ssr: true,
  validateSearch: ChallengeEntityAnalysisRouteSearchSchema,
  headers: () =>
    createPublicPageCacheHeaders({
      browserMaxAgeSeconds: 0,
      sharedMaxAgeSeconds: 600,
      staleWhileRevalidateSeconds: 3600,
    }),
  beforeLoad: ({ params, search, location }) => {
    // A key the schema dropped as unreadable (`?year=1990`) leaves the address too: the browser reads the address
    // after hydration, and must render what the server did.
    const dropsKeys = droppedSearchKeys(ChallengeEntityAnalysisRouteSearchSchema, location?.search, search).length > 0
    const primarieRoute = resolvePrimarieEntityRouteAdapter({
      cui: params.cui,
      search: search as ChallengeEntityAnalysisRouteSearch | undefined,
    })
    const redirectSearchPatch = filterPrimarieEntityRedirectSearchPatch(
      search as Record<string, unknown> | undefined,
      primarieRoute.canonicalSearchPatch,
    )

    if (!dropsKeys && !hasPrimarieEntityCanonicalSearchPatch(redirectSearchPatch)) {
      return
    }

    throw redirect({
      to: '/primarie/$cui',
      params,
      search: applyPrimarieEntityCanonicalSearchPatch(
        search as Record<string, unknown>,
        redirectSearchPatch,
      ),
      replace: true,
    })
  },
  head: ({ params, match }: { params: { cui: string }; match: { loaderData?: Record<string, unknown>; search?: Record<string, unknown>; context?: { locale?: string } } }) => {
    if (match.loaderData?.recordUnread) return {}
    const loaderPayload = resolvePrimarieHeadLoaderPayload(
      match.loaderData as PrimarieLoaderData | undefined,
    )

    // Never indexed (its route policy): the variant question does not arise.
    return buildEntityRouteHead({
      contract: resolveEntityPageRouteHeadContract({
        routeId: 'primarie',
        cui: params.cui,
        seoSnapshot: loaderPayload?.entitySeoSnapshot,
        requestOrigin: loaderPayload?.requestSiteUrl,
        localeSearchContext: {
          lang: (match.search as ChallengeEntityAnalysisRouteSearch | undefined)?.lang,
        },
      }),
      locale: match.context?.locale,
      isStateVariant: false,
      // The share image states the budget: only on a view that shows it (review of Task 2, #1).
      showsBudget: isEntityBudgetView((match.search as ChallengeEntityAnalysisRouteSearch | undefined)?.view),
    })
  },
  loader: async ({ context, params, location, abortController }: { context: { queryClient: import('@tanstack/react-query').QueryClient }; params: { cui: string }; location: { search: unknown }; abortController: AbortController }) => {
    const queryClient = context.queryClient
    // Started now, alongside the reads; awaited where they are needed. The
    // INS view returns before that, so a failed download there is not reported.
    // No CUI at all is a 404 before any read (the entity page's rule).
    const canonicalCui = canonicalEntityCui(params.cui)
    if (canonicalCui === null) {
      throw notFound()
    }
    // "RO4267117" or "0004267117" is the same city hall: one address, as on /entities.
    if (canonicalCui !== params.cui) {
      throw redirect({
        to: '/primarie/$cui',
        params: { cui: canonicalCui },
        search: location.search as never,
        replace: true,
        statusCode: 301,
      })
    }
    const loaderModules = loadLoaderModules()
    loaderModules.catch(() => undefined)
    const requestSiteUrl = await readEntityPageRequestOrigin()
    // The validated search, not `location.search` (the address as parsed): a key the schema dropped
    // (`?year=1990`) must not reach the reads.
    const validated = ChallengeEntityAnalysisRouteSearchSchema.safeParse(location.search)
    const primarieRoute = resolvePrimarieEntityRouteAdapter({
      cui: params.cui,
      search: validated.success ? validated.data : undefined,
    })
    const { normalizedSearch, initialSettings, executionContext, exactQueryInputs } =
      primarieRoute
    const baseLoaderPayload: EntityPageLoaderPayload = buildEntityPageLoaderPayload({
      executionContext,
      exactQueryInputs,
      requestSiteUrl,
    })
    const initialEntityPageBootstrap = createEntityPageBootstrapPayload(
      primarieRoute,
      baseLoaderPayload,
    )
    // The institution page's limit, on the server only: past it the shell goes out as a 503, and the browser runs this
    // loader again (the lazy route).
    const deadline = createEntityPageSsrDeadline()
    const unread = async (): Promise<PrimarieLoaderData> => ({
      entityPageBootstrap: initialEntityPageBootstrap,
      initialSettings,
      ...(await markRecordUnread()),
    })
    // Not an institution (`null`): its own page or a 404, as on /entities. A failed read throws instead (the error page).
    const leaveEntityPage = async (): Promise<PrimarieLoaderData> => {
      const { leaveForOwnPage } = await import('@/features/entities/lib/entity-own-page')
      const late = new AbortController()
      const signal = AbortSignal.any([abortController.signal, late.signal])
      await settleWithinDeadline(leaveForOwnPage({ cui: params.cui, lang: validated.data?.lang, signal }), deadline)
      late.abort()
      return unread()
    }
    if (isRedesignOnlyApiDeployment() && normalizedSearch.view === 'ins') {
      const { entityIdentityQueryOptions } = await import('@/lib/queries/entity-identity')
      const identityOptions = entityIdentityQueryOptions(params.cui, normalizedSearch.year)
      const identity = await settleWithinDeadline(queryClient.ensureQueryData(identityOptions), deadline)
      if (identity.status === 'timed-out') {
        await abandonServerQuery(queryClient, identityOptions.queryKey)
        return unread()
      }
      if (identity.value === null) {
        return await leaveEntityPage()
      }
      return { entityPageBootstrap: initialEntityPageBootstrap, initialSettings } satisfies PrimarieLoaderData
    }
    const reportPeriod = exactQueryInputs.entityDetails.reportPeriod
    const bootstrapOutcome = await runEntityPageBootstrapWithinDeadline({
      queryClient,
      executionContext,
      exactQueryInputs,
      requestSiteUrl,
      blockingQueryIds: resolveBlockingQueryIds({
        queryPlan: initialEntityPageBootstrap.queryPlan,
        view: normalizedSearch.view,
      }),
      deadline,
    })
    if (bootstrapOutcome.status === 'timed-out') {
      return unread()
    }
    const bootstrapResult = bootstrapOutcome.result
    if (bootstrapResult.entityDetails === null) {
      return await leaveEntityPage()
    }
    const entityPageBootstrap = createEntityPageBootstrapPayload(
      primarieRoute,
      bootstrapResult.payload,
    )
    const [
      { applyMapRuntimeConfig },
      { getChallengeEntityMapPreviewDefinition },
      { challengeEntitySubordinateRankingQueryOptions },
      { advancedMapAnalyticsSeriesDataQueryOptions },
      { geoJsonQueryOptions },
      { toReportTypeValue },
    ] = await loaderModules
    const entity = bootstrapResult.entityDetails as EntityDetailsData | undefined
    const isCountyEntity =
      entity?.entity_type === 'admin_county_council' || entity?.cui === '4267117'
    const selectedMapPreviewDefinition = getChallengeEntityMapPreviewDefinition(
      normalizedSearch.public_map,
    )
    const runtimeMapState = applyMapRuntimeConfig(
      selectedMapPreviewDefinition.mapState,
      {
        reportPeriodOverride: reportPeriod,
        selectedYearOverride: normalizedSearch.year,
        reportTypeOverride: toReportTypeValue(normalizedSearch.report_type),
        normalizationOverride: normalizedSearch.normalization,
        currencyOverride: executionContext.publicSettings.currency,
        inflationAdjustedOverride: executionContext.publicSettings.inflationAdjusted,
        forceMapActiveView: true,
      },
    )

    if (typeof window !== 'undefined') {
      void queryClient.prefetchQuery(
        challengeEntitySubordinateRankingQueryOptions({
          entityCui: normalizedSearch.main_creditor_cui ?? params.cui,
          reportPeriod,
          normalizationOptions: {
            currency: executionContext.publicSettings.currency,
            inflation_adjusted: executionContext.publicSettings.inflationAdjusted,
          },
        }),
      )

      void queryClient.prefetchQuery(geoJsonQueryOptions('UAT'))

      if (isCountyEntity) {
        void queryClient.prefetchQuery(geoJsonQueryOptions('County'))
      }

      void queryClient.prefetchQuery(
        advancedMapAnalyticsSeriesDataQueryOptions({
          series: runtimeMapState.series,
        }),
      )
    }

    return {
      entityPageBootstrap,
      initialSettings,
    } satisfies PrimarieLoaderData
  },
  pendingComponent: ChallengeEntityAnalysisLoadingShell,
})
