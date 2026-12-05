import { isRedesignOnlyApiDeployment } from '@/lib/api/api-mode'
import {
  lazy,
  Suspense,
  startTransition,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import {
  createLazyFileRoute,
  useNavigate,
  useRouter,
} from '@tanstack/react-router'
import { Button } from '@/components/ui/button'
import { ChallengesContentFrame } from '@/features/challenges/components/layout/challenges-content-frame'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import type { EntitySearchSchema } from '@/components/entities/validation'
import type { MapEntitySelection } from '@/features/advanced-map-analytics/types/map-entity-selection'
import {
  ChallengeEntityAnalysisPage,
  type ChallengeEntityAnalysisPageState,
} from '@/features/challenges/components/analysis/challenge-entity-analysis-page'
import type { ChallengeEntityInitialSettings } from '@/features/challenges/components/analysis/challenge-entity-analysis-queries'
import type { BudgetItemAnalyticsSearchState } from '@/features/challenges/components/analysis/budget-item-analytics-search-state'
import {
  CHALLENGE_ENTITY_ANALYSIS_INS_SEARCH_KEYS,
  buildChallengeEntityAnalysisCanonicalSearchPatch,
  encodeChallengeEntityAnalyticsSearchState,
  encodeChallengeTreemapPath,
  normalizeChallengeEntityAnalysisSearch,
  type ChallengeEntityAnalysisRouteSearch,
  type ChallengeEntityAnalysisUrlState,
} from '@/features/challenges/schemas/challenge-entity-analysis-route-search-schema'
import type { EntityPageLoaderPayload } from '@/features/entities/page-core'
import { getModelContext } from '@/lib/webmcp/model-context'
import { ClientOnly } from '@/components/ssr/ClientOnly'
import type { EntityRouteSsrBootstrapStatus } from './entities.$cui'
import { normalizeEntitiesEntityRouteView } from '@/features/entities/page-core/route-adapters/entities-entity-route-adapter'
import {
  hasForcedOverrides,
  type ForcedOverrides,
} from '@/lib/globalSettings/params'
import { toExecutionReportType, type GqlReportType } from '@/schemas/reporting'

const EntityPageAgentTools = lazy(() => import('@/features/entities/agent/entity-page-agent-tools')
  .then(({ EntityPageAgentTools }) => ({ default: EntityPageAgentTools })))

export const Route = createLazyFileRoute('/entities/$cui')({
  component: EntityDetailsRoutePage,
})

type EntitiesEntityRouteLoaderData = {
  readonly initialSettings?: ChallengeEntityInitialSettings
  readonly ssrSettings?: ChallengeEntityInitialSettings
  readonly forcedOverrides?: ForcedOverrides
  readonly entityPageBootstrap?: {
    readonly loaderPayload?: Pick<
      EntityPageLoaderPayload,
      | 'entitySeoSnapshot'
      | 'ssrEntityDetailsParams'
      | 'ssrEntityExecutionLineItemsParams'
      | 'requestSiteUrl'
    >
  }
  readonly ssrBootstrapStatus?: EntityRouteSsrBootstrapStatus
}

function mapEntitiesReportTypeToChallengeReportType(
  reportType: GqlReportType | undefined,
): ChallengeEntityAnalysisRouteSearch['report_type'] {
  return toExecutionReportType(reportType)
}

function mapEntitiesNormalizationToChallengeNormalization(
  normalization: EntitySearchSchema['normalization'],
): ChallengeEntityAnalysisUrlState['normalization'] {
  return normalization === 'per_capita' || normalization === 'per_capita_euro'
    ? 'per_capita'
    : 'total'
}

function mapEntitiesCurrencyToChallengeCurrency(
  search: EntitySearchSchema | undefined,
): ChallengeEntityAnalysisRouteSearch['currency'] {
  if (
    search?.normalization === 'total_euro' ||
    search?.normalization === 'per_capita_euro'
  ) {
    return 'EUR'
  }

  return search?.currency
}

function getLegacyEuroForcedSettings(
  search: EntitySearchSchema | undefined,
): ForcedOverrides | undefined {
  return (
    search?.normalization === 'total_euro' ||
    search?.normalization === 'per_capita_euro'
  )
    ? { currency: 'EUR' }
    : undefined
}

function toChallengeRouteSearch(
  search: EntitySearchSchema | undefined,
): ChallengeEntityAnalysisRouteSearch {
  return {
    lang: search?.lang,
    period: search?.period,
    year: search?.year,
    month: search?.month,
    quarter: search?.quarter,
    report_type: mapEntitiesReportTypeToChallengeReportType(search?.report_type),
    main_creditor_cui: search?.main_creditor_cui,
    normalization: mapEntitiesNormalizationToChallengeNormalization(
      search?.normalization,
    ),
    view: normalizeEntitiesEntityRouteView(search?.view),
    treemap_account: search?.treemap_account ?? search?.accountCategory,
    expense_type: search?.expense_type,
    // The entity search also knows 'all' and 'transfers-only' (older links): only an exclusion changes the page.
    transferFilter: search?.transferFilter === 'no-transfers' ? 'no-transfers' : undefined,
    treemap_primary: search?.treemap_primary ?? search?.treemapPrimary,
    treemap_depth: search?.treemap_depth,
    treemap_path: search?.treemap_path ?? search?.treemapPath,
    evolution_account: search?.evolution_account,
    evolution_primary: search?.evolution_primary,
    public_map: search?.public_map,
    notificationModal: search?.notificationModal,
    analytics: search?.analytics as ChallengeEntityAnalysisRouteSearch['analytics'],
    commitments_grouping:
      search?.commitments_grouping ?? search?.commitmentsGrouping,
    commitments_detail_level:
      search?.commitments_detail_level ?? search?.commitmentsDetailLevel,
    currency: mapEntitiesCurrencyToChallengeCurrency(search),
    inflation_adjusted: search?.inflation_adjusted,
    show_period_growth: search?.show_period_growth,
    insDataset: search?.insDataset,
    insSearch: search?.insSearch,
    insRoot: search?.insRoot,
    insTemporal: search?.insTemporal,
    insExplorer: search?.insExplorer,
    insSeries: search?.insSeries,
    insUnit: search?.insUnit,
    insSourcePins: search?.insSourcePins,
    insSourceUnit: search?.insSourceUnit,
    insSourceCadence: search?.insSourceCadence,
  }
}

function mergeWindowManagedSearchState(
  previousSearch: Record<string, unknown>,
): Record<string, unknown> {
  const nextSearch = { ...previousSearch }

  if (isRedesignOnlyApiDeployment() || typeof window === 'undefined') {
    return nextSearch
  }

  const currentSearchParams = new URLSearchParams(window.location.search)

  for (const searchKey of CHALLENGE_ENTITY_ANALYSIS_INS_SEARCH_KEYS) {
    const searchValue = currentSearchParams.get(searchKey)

    if (searchValue === null) {
      continue
    }

    nextSearch[searchKey] = searchValue
  }

  return nextSearch
}

function applySearchPatch(
  previousSearch: Record<string, unknown>,
  patch: Partial<ChallengeEntityAnalysisRouteSearch>,
) {
  const nextSearch = mergeWindowManagedSearchState(previousSearch) as Record<
    string,
    unknown
  >

  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined) {
      delete nextSearch[key]
      continue
    }

    nextSearch[key] = value
  }

  return nextSearch
}

function isSearchPatchEmpty(
  patch: Partial<ChallengeEntityAnalysisRouteSearch>,
): boolean {
  return Object.keys(patch).length === 0
}

function toPageState(
  searchState: ChallengeEntityAnalysisUrlState,
): ChallengeEntityAnalysisPageState {
  return {
    periodType: searchState.period,
    selectedYear: searchState.year,
    quarter: searchState.quarter,
    month: searchState.month,
    reportType: searchState.report_type,
    mainCreditorCui: searchState.main_creditor_cui,
    normalization: searchState.normalization,
    activeView: searchState.view,
    treemapAccountCategory: searchState.treemap_account,
    expenseType: searchState.expense_type,
    excludeTransfers: searchState.transferFilter === 'no-transfers',
    treemapPrimary: searchState.treemap_primary,
    treemapDepth: searchState.treemap_depth,
    treemapPath: searchState.treemap_path?.split(',').filter(Boolean) ?? [],
    evolutionAccountCategory: searchState.evolution_account,
    evolutionPrimary: searchState.evolution_primary,
    mapPreviewKey: searchState.public_map,
    showPeriodGrowth: searchState.show_period_growth,
  }
}

function normalizeSelectionText(value: string | undefined): string | undefined {
  const trimmedValue = value?.trim()
  return trimmedValue ? trimmedValue : undefined
}

export function EntityDetailsRoutePage() {
  const { cui } = Route.useParams()
  const search = Route.useSearch() as EntitySearchSchema
  const loaderData = Route.useLoaderData() as
    | EntitiesEntityRouteLoaderData
    | undefined
  const navigate = useNavigate({
    from: '/entities/$cui',
  })
  const router = useRouter()
  const ssrBootstrapStatus = loaderData?.ssrBootstrapStatus
  // The native INS view's payload never carries the entity (its head is the
  // nameless base either way), so a reload there could not change anything.
  const canRecoverHead = !(
    isRedesignOnlyApiDeployment() &&
    normalizeEntitiesEntityRouteView(search?.view) === 'ins'
  )
  // The loader result whose recovery has started. The status only changes
  // once a reload finishes, so StrictMode's development effect replay sees
  // the same object and does not invalidate twice; a reload that ends
  // `cancelled` (the reader changed a filter mid-recovery) produces a new
  // object and gets its own attempt.
  const recoveryStartedFor = useRef<EntitiesEntityRouteLoaderData | null>(null)
  useEffect(() => {
    if (
      loaderData === undefined ||
      ssrBootstrapStatus === undefined ||
      ssrBootstrapStatus === 'complete' ||
      !canRecoverHead ||
      recoveryStartedFor.current === loaderData
    ) {
      return
    }

    // The loader returned without entity data: the server hit its deadline
    // and served the shell, or an earlier client reload was cancelled.
    // Re-running the loader here completes the payload and, through `head`,
    // the entity's title, description and structured data. `sync` matters:
    // a background reload re-runs `head` before the loader finishes, with the
    // stale payload. The match keeps its data while it reloads, so the page
    // stays on screen, and the entity query is shared with the page's own
    // hook, so nothing is fetched twice.
    recoveryStartedFor.current = loaderData
    void router.invalidate({ sync: true })
  }, [canRecoverHead, loaderData, router, ssrBootstrapStatus])
  const [pendingMapEntitySelection, setPendingMapEntitySelection] =
    useState<MapEntitySelection | null>(null)
  const [isConfirmingMapEntitySelection, setIsConfirmingMapEntitySelection] =
    useState(false)

  const challengeSearch = useMemo(
    () => toChallengeRouteSearch(search),
    [search],
  )
  const normalizedSearch = useMemo(
    () => normalizeChallengeEntityAnalysisSearch(challengeSearch),
    [challengeSearch],
  )
  const hasExplicitReportType = search?.report_type !== undefined
  const pageState = useMemo(
    () => toPageState(normalizedSearch),
    [normalizedSearch],
  )
  const searchInitialSettings = useMemo<ChallengeEntityInitialSettings | undefined>(
    () => {
      if (
        challengeSearch.currency === undefined &&
        challengeSearch.inflation_adjusted === undefined
      ) {
        return undefined
      }

      return {
        currency: challengeSearch.currency ?? 'RON',
        inflationAdjusted: challengeSearch.inflation_adjusted ?? false,
      }
    },
    [challengeSearch.currency, challengeSearch.inflation_adjusted],
  )

  useEffect(() => {
    setPendingMapEntitySelection(null)
    setIsConfirmingMapEntitySelection(false)
  }, [cui])

  const updateSearch = useCallback(
    (
      patch: Partial<ChallengeEntityAnalysisRouteSearch>,
      options?: {
        readonly replace?: boolean
        readonly resetScroll?: boolean
      },
    ) => {
      if (isSearchPatchEmpty(patch)) {
        return
      }

      startTransition(() => {
        void navigate({
          search: (previousSearch) =>
            applySearchPatch(
              previousSearch as Record<string, unknown>,
              patch,
            ),
          replace: options?.replace ?? true,
          resetScroll: options?.resetScroll ?? false,
        })
      })
    },
    [navigate],
  )

  const handleStateChange = useCallback(
    (patch: Partial<ChallengeEntityAnalysisPageState>) => {
      const searchPatch: Partial<ChallengeEntityAnalysisRouteSearch> = {}

      if (patch.selectedYear !== undefined) {
        searchPatch.year = patch.selectedYear
        searchPatch.commitments_period_page = undefined
      }

      if (patch.periodType !== undefined) {
        searchPatch.period = patch.periodType
        searchPatch.commitments_period_page = undefined
      }

      if (patch.month !== undefined) {
        searchPatch.month = patch.month
        searchPatch.commitments_period_page = undefined
      }

      if (patch.quarter !== undefined) {
        searchPatch.quarter = patch.quarter
        searchPatch.commitments_period_page = undefined
      }

      if (patch.reportType !== undefined) {
        searchPatch.report_type = patch.reportType
        searchPatch.commitments_period_page = undefined
      } else if (
        search?.report_type !== undefined &&
        search.report_type !== challengeSearch.report_type
      ) {
        searchPatch.report_type = challengeSearch.report_type
      }

      if (Object.prototype.hasOwnProperty.call(patch, 'mainCreditorCui')) {
        searchPatch.main_creditor_cui = patch.mainCreditorCui
      }

      if (patch.normalization !== undefined) {
        searchPatch.normalization = patch.normalization
      } else if (
        search?.normalization !== undefined &&
        search.normalization !== challengeSearch.normalization
      ) {
        searchPatch.normalization = challengeSearch.normalization
      }

      if (patch.activeView !== undefined) {
        searchPatch.view = patch.activeView
      } else if (
        search?.view !== undefined &&
        search.view !== challengeSearch.view
      ) {
        searchPatch.view = challengeSearch.view
      }

      if (patch.treemapAccountCategory !== undefined) {
        searchPatch.treemap_account = patch.treemapAccountCategory
      }

      if (Object.prototype.hasOwnProperty.call(patch, 'expenseType')) {
        searchPatch.expense_type = patch.expenseType
      }

      if (patch.excludeTransfers !== undefined) {
        searchPatch.transferFilter = patch.excludeTransfers ? 'no-transfers' : undefined
      }

      if (patch.treemapPrimary !== undefined) {
        searchPatch.treemap_primary = patch.treemapPrimary
      }

      if (patch.treemapDepth !== undefined) {
        searchPatch.treemap_depth = patch.treemapDepth
      }

      if (patch.treemapPath !== undefined) {
        searchPatch.treemap_path = encodeChallengeTreemapPath(patch.treemapPath)
      } else if (patch.treemapDepth !== undefined) {
        searchPatch.treemap_path = undefined
      }

      if (patch.evolutionAccountCategory !== undefined) {
        searchPatch.evolution_account = patch.evolutionAccountCategory
      }

      if (patch.evolutionPrimary !== undefined) {
        searchPatch.evolution_primary = patch.evolutionPrimary
      }

      if (patch.mapPreviewKey !== undefined) {
        searchPatch.public_map = patch.mapPreviewKey
      }

      const nextNormalizedState = normalizeChallengeEntityAnalysisSearch({
        ...challengeSearch,
        ...searchPatch,
      })
      const canonicalSearchPatch =
        buildChallengeEntityAnalysisCanonicalSearchPatch(
          challengeSearch,
          nextNormalizedState,
        )

      if (
        !hasExplicitReportType &&
        searchPatch.report_type === undefined
      ) {
        canonicalSearchPatch.report_type = undefined
      }

      if (
        searchPatch.view !== undefined &&
        search?.view !== searchPatch.view
      ) {
        canonicalSearchPatch.view = searchPatch.view
      }
      if (
        searchPatch.report_type !== undefined &&
        search?.report_type !== searchPatch.report_type
      ) {
        canonicalSearchPatch.report_type = searchPatch.report_type
      }
      if (
        searchPatch.normalization !== undefined &&
        search?.normalization !== searchPatch.normalization
      ) {
        canonicalSearchPatch.normalization = searchPatch.normalization
      }
      if (
        challengeSearch.currency !== undefined &&
        search?.currency !== challengeSearch.currency
      ) {
        canonicalSearchPatch.currency = challengeSearch.currency
      }

      updateSearch(
        canonicalSearchPatch,
        patch.activeView !== undefined
          ? {
              replace: false,
              resetScroll: true,
            }
          : undefined,
      )
    },
    [
      challengeSearch,
      hasExplicitReportType,
      search?.currency,
      search?.normalization,
      search?.report_type,
      search?.view,
      updateSearch,
    ],
  )

  const handleCommitmentsViewStateChange = useCallback(
    (
      grouping: 'fn' | 'ec',
      detailLevel: 'chapter' | 'detailed',
    ) => {
      updateSearch({
        commitments_grouping: grouping,
        commitments_detail_level: detailLevel,
      })
    },
    [updateSearch],
  )

  const handleConfirmMapEntitySelection = useCallback(() => {
    if (!pendingMapEntitySelection) {
      return
    }

    setIsConfirmingMapEntitySelection(true)

    startTransition(() => {
      void Promise.resolve()
        .then(() =>
          navigate({
            to: '/entities/$cui',
            params: { cui: pendingMapEntitySelection.entityCui },
            search: (previousSearch) =>
              mergeWindowManagedSearchState(
                {...previousSearch as Record<string, unknown>, commitments_period_page: undefined},
              ),
            replace: false,
            resetScroll: false,
          }),
        )
        .finally(() => {
          setPendingMapEntitySelection(null)
          setIsConfirmingMapEntitySelection(false)
        })
    })
  }, [navigate, pendingMapEntitySelection])

  const handleMapEntitySelection = useCallback(
    (selection: MapEntitySelection) => {
      setPendingMapEntitySelection(selection)
    },
    [],
  )

  const handleAnalyticsTargetChange = useCallback(
    (target: BudgetItemAnalyticsSearchState | null) => {
      updateSearch({
        analytics: encodeChallengeEntityAnalyticsSearchState(target),
      })
    },
    [updateSearch],
  )

  const dialogLanguage = normalizedSearch.lang === 'en' ? 'en' : 'ro'
  const initialSettings =
    loaderData?.initialSettings ??
    loaderData?.ssrSettings ??
    searchInitialSettings
  const forcedSettings = hasForcedOverrides(loaderData?.forcedOverrides)
    ? loaderData.forcedOverrides
    : getLegacyEuroForcedSettings(search)
  const ssrLoaderPayload = loaderData?.entityPageBootstrap?.loaderPayload
  const selectedEntityName = normalizeSelectionText(
    pendingMapEntitySelection?.entityName,
  )
  const selectedCountyName = normalizeSelectionText(
    pendingMapEntitySelection?.countyName,
  )
  const selectedEntityLabel =
    selectedEntityName ??
    (dialogLanguage === 'en' ? 'Selected entity' : 'Entitatea selectată')
  const confirmationTitle =
    dialogLanguage === 'en'
      ? 'Switch to a different entity?'
      : 'Schimbi entitatea?'
  const confirmationDescription =
    dialogLanguage === 'en'
      ? 'Your current filters and view will be kept.'
      : 'Filtrele și vizualizarea curentă rămân la fel.'
  const confirmationButtonLabel =
    dialogLanguage === 'en' ? 'Open analysis' : 'Deschide analiza'
  const cancelButtonLabel =
    dialogLanguage === 'en' ? 'Cancel' : 'Anulează'

  return (
    <>
      {/* WebMCP tools for browser agents, where the browser offers them (SEO/agent pilot, S4). */}
      <ClientOnly>
        {getModelContext() && <Suspense fallback={null}>
          <EntityPageAgentTools cui={cui} loaderPayload={loaderData?.entityPageBootstrap?.loaderPayload} search={search} />
        </Suspense>}
      </ClientOnly>
      <ChallengesContentFrame>
        <ChallengeEntityAnalysisPage
          entityCui={cui}
          languageQuery={normalizedSearch.lang}
          pageVariant="entities"
          hasExplicitReportType={hasExplicitReportType}
          state={pageState}
          commitmentsGrouping={normalizedSearch.commitments_grouping}
          commitmentsDetailLevel={normalizedSearch.commitments_detail_level}
          analyticsTarget={normalizedSearch.analytics}
          initialSettings={initialSettings}
          forcedSettings={forcedSettings}
          ssrLoaderPayload={ssrLoaderPayload}
          onStateChange={handleStateChange}
          insSearch={search}
          onInsSearchChange={updateSearch}
          commitmentPeriodSelection={search}
          onCommitmentPeriodSelectionChange={updateSearch}
          onCommitmentsViewStateChange={handleCommitmentsViewStateChange}
          onAnalyticsTargetChange={handleAnalyticsTargetChange}
          onEntityCuiChange={handleMapEntitySelection}
        />
      </ChallengesContentFrame>

      <Dialog
        open={Boolean(pendingMapEntitySelection)}
        onOpenChange={(isOpen) => {
          if (!isOpen && !isConfirmingMapEntitySelection) {
            setPendingMapEntitySelection(null)
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{confirmationTitle}</DialogTitle>
            <DialogDescription>
              {confirmationDescription}
            </DialogDescription>
          </DialogHeader>

          {pendingMapEntitySelection ? (
            <div className="rounded-lg border border-border/60 bg-muted/40 px-4 py-3">
              <p className="text-sm font-semibold text-foreground">
                {selectedEntityLabel}
              </p>
              <p className="mt-1 text-sm text-muted-foreground">
                {[selectedCountyName, `CUI ${pendingMapEntitySelection.entityCui}`]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            </div>
          ) : null}

          <DialogFooter className="sm:justify-between">
            <Button
              type="button"
              variant="outline"
              onClick={() => setPendingMapEntitySelection(null)}
              disabled={isConfirmingMapEntitySelection}
            >
              {cancelButtonLabel}
            </Button>
            <Button
              type="button"
              onClick={handleConfirmMapEntitySelection}
              disabled={
                !pendingMapEntitySelection || isConfirmingMapEntitySelection
              }
            >
              {confirmationButtonLabel}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
