import { isRedesignOnlyApiDeployment } from '@/lib/api/api-mode'
import { entityDetailsQueryOptions } from '@/lib/hooks/useEntityDetails'
import { entityIdentityQueryOptions } from '@/lib/queries/entity-identity'
import { isCancelledError } from '@tanstack/react-query'
import { createFileRoute, isNotFound, isRedirect, notFound, redirect } from '@tanstack/react-router'
import { entitySearchSchema, type EntitySearchSchema } from '@/components/entities/validation'
import {
  abandonServerQuery,
  buildEntityPageLoaderPayload,
  createEntityPageDegradedHeaders,
  createEntityPageSsrDeadline,
  getEntityPageQueryPlan,
  markEntityPageResponseDegraded,
  readEntityPageRequestOrigin,
  resolveEntityPageQueryInputs,
  runEntityPageBootstrapWithinDeadline,
  settleWithinDeadline,
  type EntityPageExecutionContext,
  type EntityPageLoaderPayload,
} from '@/features/entities/page-core'
import { EntityPagePending } from '@/features/entities/components/entity-page-pending'
import {
  isEntityPageStateVariant,
  resolveEntityPageRouteHeadContract,
} from '@/features/entities/page-core/seo/entity-page-route-policy'
import { resolveEntitiesEntityRouteAdapter } from '@/features/entities/page-core/route-adapters/entities-entity-route-adapter'
import { buildEntityRouteHead } from '@/features/entities/seo/entity-share-seo'
import { normalizeEntitiesEntityRouteView } from '@/features/entities/page-core/route-adapters/entities-entity-route-adapter'
import { canonicalEntityCui, isEntityBudgetView } from '@/features/entities/lib/entity-page-views'
import {
  parseBooleanParam,
  parseCurrencyParam,
  resolveNormalizationSettings,
} from '@/lib/globalSettings/params'
import { createNoStoreHeaders, createPublicPageCacheHeaders } from '@/lib/http-cache'
import { readClientCurrencyPreference, readClientInflationAdjustedPreference } from '@/lib/user-preferences'
import { toExecutionReportType } from '@/schemas/reporting'

export type { EntitySearchSchema } from '@/components/entities/validation'

type EntityPageBootstrapPayload = {
  readonly executionContext: EntityPageExecutionContext
  readonly exactQueryInputs: ReturnType<
    typeof resolveEntitiesEntityRouteAdapter
  >['exactQueryInputs']
  readonly queryPlan: ReturnType<typeof getEntityPageQueryPlan>
  readonly loaderPayload: EntityPageLoaderPayload
}

/**
 * Anything but `complete` means the payload carries no entity data and the
 * lazy route should re-run the loader on the client to complete it and the
 * `<head>`:
 * - `timed-out`: the server hit the SSR deadline before the blocking queries
 *   resolved and served the shell, as a 503 with no-store;
 * - `cancelled`: a client-side reload lost its query when the page moved on
 *   (see the loader's catch). Returning to the page later must recover again,
 *   which a `complete` payload without a name would never trigger.
 */
export type EntityRouteSsrBootstrapStatus = 'complete' | 'timed-out' | 'cancelled'

type EntityRouteLoaderData = {
  readonly entityPageBootstrap: EntityPageBootstrapPayload
  readonly initialSettings: {
    readonly currency: 'RON' | 'EUR' | 'USD'
    readonly inflationAdjusted: boolean
  }
  readonly ssrSettings: {
    readonly currency: 'RON' | 'EUR' | 'USD'
    readonly inflationAdjusted: boolean
  }
  readonly forcedOverrides: ReturnType<typeof resolveNormalizationSettings>['forcedOverrides']
  readonly ssrBootstrapStatus: EntityRouteSsrBootstrapStatus
}

type EntitiesEntityRouteAdapter = ReturnType<typeof resolveEntitiesEntityRouteAdapter>

function resolveEffectiveEntitiesPublicSettings(
  cui: string,
  search: EntitySearchSchema,
): {
  readonly adapter: ReturnType<typeof resolveEntitiesEntityRouteAdapter>
  readonly forcedOverrides: ReturnType<typeof resolveNormalizationSettings>['forcedOverrides']
  readonly ssrSettings: EntityRouteLoaderData['ssrSettings']
} {
  const adapter = resolveEntitiesEntityRouteAdapter({
    cui,
    search,
  })
  const normalizationRaw = adapter.normalizedSearch.normalization
  const { forcedOverrides } = resolveNormalizationSettings(normalizationRaw)
  const isClient = typeof globalThis.window !== 'undefined'
  const clientCurrency = isClient ? readClientCurrencyPreference() : null
  const clientInflationAdjusted = isClient
    ? readClientInflationAdjustedPreference()
    : null
  const currency =
    forcedOverrides.currency
    ?? parseCurrencyParam(search.currency)
    ?? clientCurrency
    ?? adapter.urlPublicSettings.currency
  const inflationAdjusted =
    forcedOverrides.inflationAdjusted
    ?? parseBooleanParam(
      (search as { inflation_adjusted?: unknown }).inflation_adjusted,
    )
    ?? clientInflationAdjusted
    ?? adapter.urlPublicSettings.inflationAdjusted
  const publicSettings = {
    ...adapter.urlPublicSettings,
    currency,
    inflationAdjusted,
  }

  return {
    adapter: resolveEntitiesEntityRouteAdapter({
      cui,
      search,
      publicSettingsOverride: publicSettings,
    }),
    forcedOverrides,
    ssrSettings: {
      currency,
      inflationAdjusted,
    },
  }
}

function resolveEntitiesExecutionContext(
  cui: string,
  search: EntitySearchSchema,
): {
  readonly adapter: ReturnType<typeof resolveEntitiesEntityRouteAdapter>
  readonly executionContext: EntityPageExecutionContext
  readonly ssrSettings: EntityRouteLoaderData['ssrSettings']
  readonly forcedOverrides: EntityRouteLoaderData['forcedOverrides']
} {
  const { adapter, ssrSettings, forcedOverrides } =
    resolveEffectiveEntitiesPublicSettings(cui, search)

  return {
    adapter,
    executionContext: adapter.executionContext,
    ssrSettings,
    forcedOverrides,
  }
}

function createEntityPageBootstrapPayload(
  adapter: ReturnType<typeof resolveEntitiesEntityRouteAdapter>,
  loaderPayload: EntityPageLoaderPayload,
): EntityPageBootstrapPayload {
  return {
    executionContext: adapter.executionContext,
    exactQueryInputs: adapter.exactQueryInputs,
    queryPlan: getEntityPageQueryPlan({
      context: adapter.executionContext,
    }),
    loaderPayload,
  }
}

function resolveAdapterWithEffectiveReportType(
  adapter: EntitiesEntityRouteAdapter,
  effectiveReportType: EntityPageExecutionContext['effectiveReportType'],
): EntitiesEntityRouteAdapter {
  const executionContext: EntityPageExecutionContext = {
    ...adapter.executionContext,
    effectiveReportType,
  }

  return {
    ...adapter,
    executionContext,
    exactQueryInputs: resolveEntityPageQueryInputs({
      context: executionContext,
    }),
  }
}

export const Route = createFileRoute('/entities/$cui')({
  validateSearch: entitySearchSchema,
  beforeLoad: ({ params, search, location }) => {
    // One address per entity: no CUI at all is a 404 before any read, and
    // "RO4267117" or "04267117" move to /entities/4267117 (the API reads them as
    // the same entity). The CUI that reaches the loader, the head and the
    // markdown is digits only.
    const canonicalCui = canonicalEntityCui(params.cui)
    if (canonicalCui === null) {
      throw notFound()
    }
    if (canonicalCui !== params.cui) {
      throw redirect({
        to: '/entities/$cui',
        params: { cui: canonicalCui },
        search: location.search,
        hash: location.hash,
        replace: true,
        statusCode: 301,
      })
    }
    if (search.normalization === 'percent_gdp') {
      // The entity view supports total and per-capita values.
      throw redirect({
        to: '/entities/$cui',
        params,
        search: { ...location.search, normalization: 'total' },
        hash: location.hash,
        replace: true,
        statusCode: 302,
      })
    }
  },
  loader: async ({ context, params, location, abortController }): Promise<EntityRouteLoaderData> => {
    const queryClient = context.queryClient
    const requestSiteUrl = await readEntityPageRequestOrigin()
    const search = entitySearchSchema.parse(location.search)
    const { adapter, executionContext, ssrSettings, forcedOverrides } =
      resolveEntitiesExecutionContext(params.cui, search)
    const shouldResolveDefaultReportType =
      executionContext.reportType === undefined &&
      executionContext.effectiveReportType === undefined
    const settings = {
      initialSettings: ssrSettings,
      ssrSettings,
      forcedOverrides,
    }
    // Server only. The client has no deadline: its pending component covers a
    // slow loader, and the server's shell is what the deadline protects.
    const deadline = createEntityPageSsrDeadline()
    // The payload without entity data: the response when the SSR deadline
    // wins, and the fallback when the prefetch cannot complete.
    const withoutEntityDetails = (
      payloadAdapter: EntitiesEntityRouteAdapter,
      ssrBootstrapStatus: EntityRouteSsrBootstrapStatus,
    ): EntityRouteLoaderData => ({
      entityPageBootstrap: createEntityPageBootstrapPayload(
        payloadAdapter,
        buildEntityPageLoaderPayload({
          executionContext: payloadAdapter.executionContext,
          exactQueryInputs: payloadAdapter.exactQueryInputs,
          requestSiteUrl,
        }),
      ),
      ...settings,
      ssrBootstrapStatus,
    })
    const timedOut = async (
      payloadAdapter: EntitiesEntityRouteAdapter,
    ): Promise<EntityRouteLoaderData> => {
      await markEntityPageResponseDegraded()
      return withoutEntityDetails(payloadAdapter, 'timed-out')
    }
    // Not an institution: its own page or a 404 (both thrown). Past the deadline the shell goes out as a 503, and the
    // browser runs this loader again.
    const leaveEntityPage = async (): Promise<EntityRouteLoaderData> => {
      const { leaveForOwnPage } = await import('@/features/entities/lib/entity-own-page')
      const late = new AbortController()
      const signal = AbortSignal.any([abortController.signal, late.signal])
      await settleWithinDeadline(leaveForOwnPage({ cui: params.cui, lang: search.lang, signal }), deadline)
      late.abort()
      return timedOut(adapter)
    }

    try {
      if (isRedesignOnlyApiDeployment() && adapter.normalizedSearch.view === 'ins') {
        const identityOptions = entityIdentityQueryOptions(
          params.cui,
          adapter.normalizedSearch.year,
        )
        const identity = await settleWithinDeadline(
          queryClient.ensureQueryData(identityOptions),
          deadline,
        )
        if (identity.status === 'timed-out') {
          await abandonServerQuery(queryClient, identityOptions.queryKey)
          return timedOut(adapter)
        }
        // `null` is a code that is no institution, as on the default view. A failed read throws instead (the error page).
        if (identity.value === null) {
          return await leaveEntityPage()
        }

        // The head names the entity from its identity (the budget is not read on this view).
        const insPayload = withoutEntityDetails(adapter, 'complete')
        const identityName = identity.value.name !== params.cui ? identity.value.name : undefined
        if (!identityName) {
          return insPayload
        }
        const { loaderPayload } = insPayload.entityPageBootstrap
        return {
          ...insPayload,
          entityPageBootstrap: {
            ...insPayload.entityPageBootstrap,
            loaderPayload: {
              ...loaderPayload,
              entitySeoSnapshot: {
                ...loaderPayload.entitySeoSnapshot,
                name: identityName,
                countyName: identity.value.uat?.county_name ?? undefined,
              },
            },
          },
        }
      }

      let activeAdapter = adapter
      let bootstrapOutcome = await runEntityPageBootstrapWithinDeadline({
        queryClient,
        executionContext,
        exactQueryInputs: adapter.exactQueryInputs,
        requestSiteUrl,
        deadline,
      })
      if (bootstrapOutcome.status === 'timed-out') {
        return timedOut(adapter)
      }

      let bootstrapResult = bootstrapOutcome.result
      if (bootstrapResult.entityDetails === null) {
        return await leaveEntityPage()
      }
      const defaultExecutionReportType = toExecutionReportType(
        bootstrapResult.entityDetails?.default_report_type,
      )

      if (
        shouldResolveDefaultReportType &&
        defaultExecutionReportType !== undefined
      ) {
        activeAdapter = resolveAdapterWithEffectiveReportType(
          adapter,
          defaultExecutionReportType,
        )
        // The native adapter already queried this effective report type. Reuse
        // that result without refreshing its age or replacing newer target data.
        const sourceKey = entityDetailsQueryOptions(
          adapter.exactQueryInputs.entityDetails,
        ).queryKey
        const targetKey = entityDetailsQueryOptions(
          activeAdapter.exactQueryInputs.entityDetails,
        ).queryKey
        const sourceState = queryClient.getQueryState(sourceKey)
        const targetState = queryClient.getQueryState(targetKey)
        const sourceExpiry = sourceState?.data?.sourceExpiresAt
        const targetExpiry = targetState?.data?.sourceExpiresAt
        if (
          sourceState?.status === 'success' &&
          !sourceState.isInvalidated &&
          sourceState.data !== undefined &&
          (sourceExpiry !== undefined && targetExpiry !== undefined
            ? sourceExpiry > targetExpiry
            : sourceState.dataUpdatedAt > (targetState?.dataUpdatedAt ?? 0))
        ) {
          queryClient.setQueryData(targetKey, sourceState.data, {
            updatedAt: sourceState.dataUpdatedAt,
          })
        }
        bootstrapOutcome = await runEntityPageBootstrapWithinDeadline({
          queryClient,
          executionContext: activeAdapter.executionContext,
          exactQueryInputs: activeAdapter.exactQueryInputs,
          requestSiteUrl,
          deadline,
        })
        if (bootstrapOutcome.status === 'timed-out') {
          return timedOut(activeAdapter)
        }
        bootstrapResult = bootstrapOutcome.result
      }

      // A missing `entityDetails` is not special-cased: the page renders the
      // same payload either way and resolves the entity through its own
      // queries. (Both arms of the branch this replaces returned an identical
      // object.)
      return {
        entityPageBootstrap: createEntityPageBootstrapPayload(
          activeAdapter,
          bootstrapResult.payload,
        ),
        ...settings,
        ssrBootstrapStatus: 'complete',
      }
    } catch (error) {
      // A missing entity or another page is the answer, not a failed prefetch: never swallowed below.
      if (isNotFound(error) || isRedirect(error)) {
        throw error
      }
      // Now that the entity query consumes its abort signal, the cache cancels
      // an in-flight fetch when its last observer leaves (the reader changed
      // year or navigated while a client-side reload — the SSR recovery, or a
      // stale-match reload — was joined to it). The page has already moved on
      // to another query, and the next navigation runs this loader again, so
      // the reload gives up on the payload instead of erroring the match.
      if (isCancelledError(error)) {
        return withoutEntityDetails(adapter, 'cancelled')
      }

      if (!import.meta.env.DEV) {
        throw error
      }

      console.warn('[entities/$cui] SSR entity prefetch failed', {
        cui: params.cui,
        error,
      })

      return withoutEntityDetails(adapter, 'complete')
    }
  },
  headers: ({ loaderData }) => {
    // A shell served past the SSR deadline carries no entity data, and an
    // errored match has no loader data at all; caching either would hand the
    // degraded page to every reader until it expired.
    if (loaderData?.ssrBootstrapStatus === 'timed-out') {
      return createEntityPageDegradedHeaders()
    }
    if (!loaderData) {
      return createNoStoreHeaders()
    }

    return createPublicPageCacheHeaders({
      sharedMaxAgeSeconds: 300,
      staleWhileRevalidateSeconds: 86400,
    })
  },
  head: ({ params, match }) => {
    // A not-found match has no loader data. The server runs heads only up to the
    // not-found boundary (the root), so the browser must not add one here
    // either: a second title would not match the server's.
    if (!match.loaderData) {
      return {}
    }
    const loaderPayload = match.loaderData.entityPageBootstrap.loaderPayload

    return buildEntityRouteHead({
      contract: resolveEntityPageRouteHeadContract({
        routeId: 'entities',
        cui: params.cui,
        seoSnapshot: loaderPayload?.entitySeoSnapshot,
        requestOrigin: loaderPayload?.requestSiteUrl,
        localeSearchContext: {
          lang: match.search.lang,
        },
      }),
      locale: match.context.locale,
      // As the page resolves it: a legacy name (?view=ranking) opens the budget view (review of Task 3, #6).
      showsBudget: isEntityBudgetView(normalizeEntitiesEntityRouteView(match.search.view)),
      isStateVariant: isEntityPageStateVariant(
        match.search,
        Object.keys(entitySearchSchema.schema().shape),
      ),
    })
  },
  pendingComponent: EntityPagePending,
  component: () => null,
})
