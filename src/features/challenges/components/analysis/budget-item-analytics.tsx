import { ChartCoverageNotice } from '@/components/charts/components/chart-coverage-notice';
import { isCountyCouncilEntity } from '@/lib/entity-territory'
import type { EntityDetailsData } from '@/lib/api/entities'
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { t } from '@lingui/core/macro'
import { Link, useNavigate } from '@tanstack/react-router'
import { ExternalLink, Minus, Plus, X } from 'lucide-react'
import { getEntityFeatureInfo } from '@/components/entities/utils'
import {
  convertToAggregatedData,
  convertToTimeSeriesData,
  useChartData,
} from '@/components/charts/hooks/useChartData'
import { ChartRenderer } from '@/components/charts/components/chart-renderer/components/ChartRenderer'
import { useGeoJsonData } from '@/hooks/useGeoJson'
import { LoadingSpinner } from '@/components/ui/LoadingSpinner'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Collapsible, CollapsibleContent } from '@/components/ui/collapsible'
import { createMapCloneHandoff } from '@/features/advanced-map-analytics/store/map-clone-handoff'
import { Input } from '@/components/ui/input'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import { Switch } from '@/components/ui/switch'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { MapAnalyticsWorkspace } from '@/features/advanced-map-analytics/components/map-analytics-workspace'
import { useMapPreviewRuntimeState } from '@/features/advanced-map-analytics/hooks/use-map-preview-runtime-state'
import { Analytics } from '@/lib/analytics'
import { useEntityDetails } from '@/lib/hooks/useEntityDetails'
import { getCommitmentsMetricOptions } from '@/lib/commitments-metrics'
import { cn } from '@/lib/utils'
import { CHALLENGE_ENTITY_ANALYSIS_EXPENSE_TYPE_VALUES } from '@/features/challenges/schemas/challenge-entity-analysis-route-search-schema'
import {
  buildBudgetItemAnalyticsFilters,
  formatBudgetItemAnalyticsPeriodLabel,
  getBudgetItemAnalyticsEmptyStateMessage,
  normalizeBudgetItemAnalyticsCode,
  type BudgetItemAnalyticsFilters,
  type BudgetItemAnalyticsProps,
} from './budget-item-analytics-context'
import {
  buildBudgetItemAnalyticsViewState,
  getBudgetItemAnalyticsChartCardTitle,
  getBudgetItemAnalyticsTabLabel,
  type BudgetItemAnalyticsResolvedViewState,
} from './budget-item-analytics-view-state'
import { useBudgetItemAnalyticsTitle } from './use-budget-item-analytics-title'
import { useThemeChartColour } from './use-theme-chart-colour'

const NOOP_ANNOTATION_HANDLER = () => {}
type BudgetItemAnalyticsCodeType = 'fn' | 'ec'
type BudgetItemAnalyticsExpenseType =
  BudgetItemAnalyticsProps['context']['expenseType']
type BudgetItemAnalyticsReportType =
  BudgetItemAnalyticsProps['context']['reportType']
type BudgetItemAnalyticsResolvedContext = BudgetItemAnalyticsResolvedViewState &
  BudgetItemAnalyticsFilters & {
    readonly analyticsProps: BudgetItemAnalyticsProps
  }
const BUDGET_ITEM_ANALYTICS_EXPENSE_TYPE_ORDER = [
  undefined,
  ...CHALLENGE_ENTITY_ANALYSIS_EXPENSE_TYPE_VALUES,
] as const satisfies readonly BudgetItemAnalyticsExpenseType[]

function buildAnalyticsCopy(
  language: BudgetItemAnalyticsResolvedViewState['language'],
  reportCopyVariant: BudgetItemAnalyticsProps['context']['reportCopyVariant'] =
    'city-hall',
) {
  const isEntityVariant = reportCopyVariant === 'entity'

  return language === 'en'
    ? {
        openChartPage: 'Open on the charts page',
        openMapPage: 'Open in map editor',
        searchFunctionalLabel: 'search fn',
        searchEconomicLabel: 'search ec',
        addFunctionalLabel: 'Add fn',
        addEconomicLabel: 'Add ec',
        functionalFieldLabel: 'Functional prefix',
        economicFieldLabel: 'Economic prefix',
        functionalPlaceholder: '65 or 65.02',
        economicPlaceholder: '10 or 10.01',
        prefixHint: 'Press Enter or leave the field to apply.',
        reportTypeLabel: 'Report type',
        reportTypeDetailedLabel: isEntityVariant
          ? 'Entity only'
          : 'Only city hall',
        reportTypeAggregatedLabel: isEntityVariant
          ? 'Entity + institutions'
          : 'City hall + subordinates',
        reportTypeSecondaryAggregatedLabel: isEntityVariant
          ? 'Entity + secondary institutions'
          : 'Secondary institutions',
        normalizationLabel: 'Normalization',
        inflationLabel: 'Inflation adjusted',
        timeframeLabel: 'Timeframe',
        selectedPeriodLabel: 'Selected period',
        commitmentsMetricLabel: 'Metric',
        expenseTypeLabel: 'Expense type',
        allExpensesLabel: 'All',
        operationsExpensesLabel: 'Operations',
        developmentExpensesLabel: 'Development',
        showExtraOptionsLabel: 'Show extra options',
        hideExtraOptionsLabel: 'Hide extra options',
      }
    : {
        openChartPage: 'Deschide în pagina de grafice',
        openMapPage: 'Deschide în editorul de hărți',
        searchFunctionalLabel: 'cauta fn',
        searchEconomicLabel: 'cauta ec',
        addFunctionalLabel: 'Adaugă fn',
        addEconomicLabel: 'Adaugă ec',
        functionalFieldLabel: 'Prefix funcțional',
        economicFieldLabel: 'Prefix economic',
        functionalPlaceholder: '65 sau 65.02',
        economicPlaceholder: '10 sau 10.01',
        prefixHint: 'Apasă Enter sau ieși din câmp pentru aplicare.',
        reportTypeLabel: 'Tip raport',
        reportTypeDetailedLabel: isEntityVariant
          ? 'Doar entitatea'
          : 'Doar primăria',
        reportTypeAggregatedLabel: isEntityVariant
          ? 'Entitatea și instituțiile'
          : 'Primăria și subordonatele',
        reportTypeSecondaryAggregatedLabel: isEntityVariant
          ? 'Entitatea și instituțiile secundare'
          : 'Instituții secundare',
        normalizationLabel: 'Normalizare',
        inflationLabel: 'Ajustat cu inflația',
        timeframeLabel: 'Interval',
        selectedPeriodLabel: 'Perioadă selectată',
        commitmentsMetricLabel: 'Metrică',
        expenseTypeLabel: 'Tip cheltuială',
        allExpensesLabel: 'Toate',
        operationsExpensesLabel: 'Operațiuni',
        developmentExpensesLabel: 'Dezvoltare',
        showExtraOptionsLabel: 'Arată opțiunile suplimentare',
        hideExtraOptionsLabel: 'Ascunde opțiunile suplimentare',
      }
}

function getBudgetItemAnalyticsExpenseTypeLabel(
  copy: ReturnType<typeof buildAnalyticsCopy>,
  expenseType: BudgetItemAnalyticsExpenseType,
) {
  if (expenseType === 'functionare') {
    return copy.operationsExpensesLabel
  }

  if (expenseType === 'dezvoltare') {
    return copy.developmentExpensesLabel
  }

  return copy.allExpensesLabel
}

function getNextBudgetItemAnalyticsExpenseType(
  expenseType: BudgetItemAnalyticsExpenseType,
): BudgetItemAnalyticsExpenseType {
  const currentIndex = BUDGET_ITEM_ANALYTICS_EXPENSE_TYPE_ORDER.indexOf(expenseType)
  const nextIndex =
    currentIndex === -1
      ? 0
      : (currentIndex + 1) % BUDGET_ITEM_ANALYTICS_EXPENSE_TYPE_ORDER.length

  return BUDGET_ITEM_ANALYTICS_EXPENSE_TYPE_ORDER[nextIndex]
}

function getBudgetItemAnalyticsReportTypeOptions(
  context: BudgetItemAnalyticsResolvedContext['analyticsProps']['context'],
): BudgetItemAnalyticsReportType[] {
  const options: readonly BudgetItemAnalyticsReportType[] =
    context.reportTypeOptions ??
    (
      context.reportType === 'SECONDARY_AGGREGATED'
        ? ['DETAILED', 'SECONDARY_AGGREGATED']
        : ['DETAILED', 'PRINCIPAL_AGGREGATED']
    )

  return Array.from(
    new Set<BudgetItemAnalyticsReportType>([...options, context.reportType]),
  )
}

function getBudgetItemAnalyticsReportTypeLabel(
  copy: ReturnType<typeof buildAnalyticsCopy>,
  reportType: BudgetItemAnalyticsReportType,
) {
  if (reportType === 'DETAILED') {
    return copy.reportTypeDetailedLabel
  }

  if (reportType === 'SECONDARY_AGGREGATED') {
    return copy.reportTypeSecondaryAggregatedLabel
  }

  return copy.reportTypeAggregatedLabel
}

type BudgetItemAnalyticsSectionProps = {
  readonly context: BudgetItemAnalyticsResolvedContext
}

function getEntityMapViewType(entity: EntityDetailsData | null | undefined) {
  return isCountyCouncilEntity(entity) ? 'County' : 'UAT'
}

function toMapViewport(
  featureInfo: ReturnType<typeof getEntityFeatureInfo> | null | undefined,
) {
  if (!featureInfo || !Array.isArray(featureInfo.center)) {
    return undefined
  }

  const [latitude, longitude] = featureInfo.center
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    return undefined
  }

  return {
    mapCenter: [latitude, longitude] as [number, number],
    mapZoom: featureInfo.zoom,
  }
}

function getCodeEditorCopy(
  language: BudgetItemAnalyticsResolvedViewState['language'],
  type: BudgetItemAnalyticsCodeType,
) {
  const copy = buildAnalyticsCopy(language)

  if (type === 'fn') {
    return {
      addLabel: copy.addFunctionalLabel,
      fieldLabel: copy.functionalFieldLabel,
      placeholder: copy.functionalPlaceholder,
      hint: copy.prefixHint,
      editLabel: (code: string) =>
        language === 'en' ? `Edit fn:${code}` : `Editează fn:${code}`,
      removeLabel: (code: string) =>
        language === 'en' ? `Remove fn:${code}` : `Elimină fn:${code}`,
    }
  }

  return {
    addLabel: copy.addEconomicLabel,
    fieldLabel: copy.economicFieldLabel,
    placeholder: copy.economicPlaceholder,
    hint: copy.prefixHint,
    editLabel: (code: string) =>
      language === 'en' ? `Edit ec:${code}` : `Editează ec:${code}`,
    removeLabel: (code: string) =>
      language === 'en' ? `Remove ec:${code}` : `Elimină ec:${code}`,
  }
}

function ClassificationExplorerLink({
  language,
  type,
}: {
  readonly language: BudgetItemAnalyticsResolvedViewState['language']
  readonly type: BudgetItemAnalyticsCodeType
}) {
  const copy = buildAnalyticsCopy(language)
  const href =
    type === 'fn'
      ? '/classifications/functional'
      : '/classifications/economic'
  const label =
    type === 'fn'
      ? copy.searchFunctionalLabel
      : copy.searchEconomicLabel

  return (
    <Button
      asChild
      variant="ghost"
      className="h-auto rounded-full border border-border/60 bg-muted/60 px-3 py-1 text-xs font-semibold hover:bg-muted"
    >
      <Link
        to={href}
        title={label}
        target="_blank"
        rel="noopener noreferrer"
      >
        {label}
        <ExternalLink className="ml-1.5 h-3.5 w-3.5" aria-hidden="true" />
      </Link>
    </Button>
  )
}

type EditableAnalyticsCodeChipProps = {
  readonly language: BudgetItemAnalyticsResolvedViewState['language']
  readonly type: BudgetItemAnalyticsCodeType
  readonly value?: string
  readonly onChange: (nextValue?: string) => void
}

function EditableAnalyticsCodeChip({
  language,
  type,
  value,
  onChange,
}: EditableAnalyticsCodeChipProps) {
  const copy = getCodeEditorCopy(language, type)
  const [isOpen, setIsOpen] = useState(false)
  const [draftValue, setDraftValue] = useState(value ?? '')
  const inputId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const isActive = Boolean(value)

  useEffect(() => {
    if (!isOpen) {
      return
    }

    setDraftValue(value ?? '')
    const focusTimer = window.setTimeout(() => {
      inputRef.current?.focus()
      inputRef.current?.select()
    }, 0)

    return () => window.clearTimeout(focusTimer)
  }, [isOpen, value])

  function commitDraft() {
    const normalizedDraftValue = normalizeBudgetItemAnalyticsCode(draftValue)
    setIsOpen(false)
    setDraftValue(normalizedDraftValue ?? '')

    if (normalizedDraftValue === value) {
      return
    }

    onChange(normalizedDraftValue)
  }

  function cancelDraft() {
    setDraftValue(value ?? '')
    setIsOpen(false)
  }

  return (
    <div
      className={cn(
        'inline-flex items-center rounded-full border text-xs font-semibold',
        isActive
          ? 'border-border/60 bg-muted/60'
          : 'border-dashed border-border/60 bg-transparent text-muted-foreground',
      )}
    >
      <Popover
        open={isOpen}
        onOpenChange={(nextOpen) => {
          if (nextOpen) {
            setDraftValue(value ?? '')
          }

          setIsOpen(nextOpen)
        }}
      >
        <PopoverTrigger asChild>
          <button
            type="button"
            aria-label={isActive ? copy.editLabel(value ?? '') : copy.addLabel}
            className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1"
          >
            {isActive ? `${type}:${value}` : copy.addLabel}
            {!isActive ? <Plus className="h-3.5 w-3.5" aria-hidden="true" /> : null}
          </button>
        </PopoverTrigger>
        <PopoverContent
          align="start"
          className="w-[220px] space-y-2 p-3"
          onOpenAutoFocus={(event) => event.preventDefault()}
        >
          <label
            htmlFor={inputId}
            className="block text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground"
          >
            {copy.fieldLabel}
          </label>
          <Input
            id={inputId}
            ref={inputRef}
            value={draftValue}
            placeholder={copy.placeholder}
            onChange={(event) =>
              setDraftValue(event.target.value.replace(/[^0-9.]/g, ''))
            }
            onBlur={() => commitDraft()}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault()
                commitDraft()
              }

              if (event.key === 'Escape') {
                event.preventDefault()
                cancelDraft()
              }
            }}
          />
          <p className="text-xs text-muted-foreground">{copy.hint}</p>
        </PopoverContent>
      </Popover>
      {isActive ? (
        <button
          type="button"
          aria-label={copy.removeLabel(value ?? '')}
          className="mr-1 rounded-full p-1 text-muted-foreground transition-colors hover:bg-background/80 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1"
          onClick={() => onChange(undefined)}
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      ) : null}
    </div>
  )
}

function AnalyticsControls({ context }: BudgetItemAnalyticsSectionProps) {
  const copy = buildAnalyticsCopy(
    context.language,
    context.analyticsProps.context.reportCopyVariant,
  )
  const supportsCommitments =
    context.analyticsProps.context.accountCategory === 'ch' &&
    context.analyticsProps.context.supportsCommitments !== false
  const canChangeReportType =
    context.analyticsProps.context.canChangeReportType !== false
  const canChangeNormalization =
    context.analyticsProps.context.canChangeNormalization !== false
  const showsExpenseType =
    context.activeTab === 'execution' &&
    context.analyticsProps.context.accountCategory === 'ch'
  const selectedPeriodLabel = `${
    copy.selectedPeriodLabel
  }: ${
    formatBudgetItemAnalyticsPeriodLabel(
      context.analyticsProps.context.currentReportPeriod,
    ) ?? context.analyticsProps.context.selectedYear
  }`
  const currentAllTimeframeLabel =
    context.activeTab === 'commitments'
      ? context.commitmentsAllTimeframeLabel
      : context.executionAllTimeframeLabel
  const commitmentsMetricOptions = useMemo(
    () => getCommitmentsMetricOptions('YEAR'),
    [],
  )
  const reportTypeOptions = getBudgetItemAnalyticsReportTypeOptions(
    context.analyticsProps.context,
  )
  const expenseTypeButtonLabel = `${copy.expenseTypeLabel}: ${getBudgetItemAnalyticsExpenseTypeLabel(
    copy,
    context.analyticsProps.context.expenseType,
  )}`
  const [showExtraControls, setShowExtraControls] = useState(false)
  const extraControlsId = useId()

  return (
    <div className="flex flex-col gap-4 border-b px-6 py-5">
      {supportsCommitments ? (
        <Tabs
          value={context.activeTab}
          onValueChange={(nextValue) =>
            context.analyticsProps.onAnalyticsViewChange?.({
              tab: nextValue as 'execution' | 'commitments',
            })
          }
        >
          <TabsList className="grid w-full grid-cols-2 rounded-full">
            <TabsTrigger value="execution">
              {getBudgetItemAnalyticsTabLabel('execution', context.language)}
            </TabsTrigger>
            <TabsTrigger value="commitments">
              {getBudgetItemAnalyticsTabLabel('commitments', context.language)}
            </TabsTrigger>
          </TabsList>
        </Tabs>
      ) : null}

      <div className="flex flex-col gap-3 lg:flex-row lg:flex-wrap lg:items-center">
        {/* On a phone the label and the two periods stack, and a long period wraps instead of widening the dialog. */}
        <div className="flex min-w-[280px] items-center justify-between gap-3 rounded-full border border-border/60 px-4 py-2 max-md:min-w-0 max-md:flex-wrap max-md:rounded-2xl">
          <span className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
            {copy.timeframeLabel}
          </span>
          <div className="flex rounded-full bg-muted p-1 max-md:w-full max-md:rounded-2xl">
            <Button
              type="button"
              size="sm"
              variant={
                context.analyticsProps.analyticsView.timeframe === 'selected'
                  ? 'default'
                  : 'ghost'
              }
              className="rounded-full tabular-nums max-md:h-auto max-md:min-h-11 max-md:min-w-0 max-md:flex-1 max-md:whitespace-normal max-md:rounded-xl"
              onClick={() =>
                context.analyticsProps.onAnalyticsViewChange?.({
                  timeframe: 'selected',
                })
              }
            >
              {selectedPeriodLabel}
            </Button>
            <Button
              type="button"
              size="sm"
              variant={
                context.analyticsProps.analyticsView.timeframe === 'all'
                  ? 'default'
                  : 'ghost'
              }
              className="rounded-full tabular-nums max-md:h-auto max-md:min-h-11 max-md:min-w-0 max-md:flex-1 max-md:whitespace-normal max-md:rounded-xl"
              onClick={() =>
                context.analyticsProps.onAnalyticsViewChange?.({
                  timeframe: 'all',
                })
              }
            >
              {currentAllTimeframeLabel}
            </Button>
          </div>
        </div>
        <Button
          type="button"
          variant="outline"
          size="icon"
          className="w-full rounded-full sm:w-9"
          onClick={() => setShowExtraControls((previousState) => !previousState)}
          aria-controls={extraControlsId}
          aria-expanded={showExtraControls}
          aria-label={
            showExtraControls
              ? copy.hideExtraOptionsLabel
              : copy.showExtraOptionsLabel
          }
        >
          {showExtraControls ? <Minus /> : <Plus />}
        </Button>
      </div>

      <Collapsible open={showExtraControls} onOpenChange={setShowExtraControls}>
        <CollapsibleContent id={extraControlsId} className="space-y-3">
          <div className="flex flex-col gap-3 lg:flex-row lg:flex-wrap lg:items-center">
            {canChangeReportType ? (
              <div className="flex min-w-[260px] items-center justify-between gap-3 rounded-full border border-border/60 px-4 py-2">
                <span className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
                  {copy.reportTypeLabel}
                </span>
                <Select
                  value={context.analyticsProps.context.reportType}
                  onValueChange={(value) =>
                    context.analyticsProps.onReportTypeChange?.(
                      value as typeof context.analyticsProps.context.reportType,
                    )
                  }
                >
                  <SelectTrigger
                    aria-label={copy.reportTypeLabel}
                    className="h-8 w-[210px] border-0 bg-transparent px-0 text-sm font-semibold shadow-none focus:ring-0 focus-visible:ring-1"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {reportTypeOptions.map((reportTypeOption) => (
                      <SelectItem key={reportTypeOption} value={reportTypeOption}>
                        {getBudgetItemAnalyticsReportTypeLabel(
                          copy,
                          reportTypeOption,
                        )}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ) : null}

            {canChangeNormalization ? (
              <div className="flex min-w-[180px] items-center justify-between gap-3 rounded-full border border-border/60 px-4 py-2">
                <span className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
                  {copy.normalizationLabel}
                </span>
                <Select
                  value={context.analyticsProps.context.normalization}
                  onValueChange={(value) =>
                    context.analyticsProps.onNormalizationChange?.(
                      value as 'total' | 'per_capita',
                    )
                  }
                >
                  <SelectTrigger
                    aria-label={copy.normalizationLabel}
                    className="h-8 w-[140px] border-0 bg-transparent px-0 text-sm font-semibold shadow-none focus:ring-0 focus-visible:ring-1"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="total">Total</SelectItem>
                    <SelectItem value="per_capita">Per capita</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            ) : null}

            <label className="flex min-w-[220px] items-center justify-between gap-3 rounded-full border border-border/60 px-4 py-2">
              <span className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
                {copy.inflationLabel}
              </span>
              <Switch
                checked={context.analyticsProps.context.inflationAdjusted}
                onCheckedChange={(checked) =>
                  context.analyticsProps.onInflationAdjustedChange?.(checked)
                }
              />
            </label>

            {supportsCommitments && context.activeTab === 'commitments' ? (
              <div className="flex min-w-[240px] items-center justify-between gap-3 rounded-full border border-border/60 px-4 py-2">
                <span className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
                  {copy.commitmentsMetricLabel}
                </span>
                <Select
                  value={context.analyticsProps.analyticsView.commitmentsMetric}
                  onValueChange={(value) =>
                    context.analyticsProps.onAnalyticsViewChange?.({
                      commitmentsMetric: value as typeof context.analyticsProps.analyticsView.commitmentsMetric,
                    })
                  }
                >
                  <SelectTrigger
                    aria-label={copy.commitmentsMetricLabel}
                    className="h-8 w-[220px] border-0 bg-transparent px-0 text-sm font-semibold shadow-none focus:ring-0 focus-visible:ring-1"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {commitmentsMetricOptions.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ) : null}

            {showsExpenseType ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-auto rounded-full px-4 py-2 text-sm font-semibold"
                onClick={() =>
                  context.analyticsProps.onExpenseTypeChange?.(
                    getNextBudgetItemAnalyticsExpenseType(
                      context.analyticsProps.context.expenseType,
                    ),
                  )
                }
              >
                {expenseTypeButtonLabel}
              </Button>
            ) : null}
          </div>
        </CollapsibleContent>
      </Collapsible>
    </div>
  )
}

function AnalyticsChartSection({ context }: BudgetItemAnalyticsSectionProps) {
  const copy = buildAnalyticsCopy(context.language)
  const { dataSeriesMap, isLoadingData, dataError } = useChartData({
    chart: context.chartSearch.chart,
    enabled: true,
  })
  // The chart link keeps the series' configured hex (the chart page's URL contract); the embedded chart draws
  // the one series in the theme's first chart colour, which reads on this panel in both themes.
  const chart = context.chartSearch.chart
  const seriesColour = useThemeChartColour('--chart-1', chart.series[0]?.config.color ?? '')
  const renderedChart = useMemo(
    () =>
      seriesColour
        ? { ...chart, series: chart.series.map((series) => ({ ...series, config: { ...series.config, color: seriesColour } })) }
        : chart,
    [chart, seriesColour],
  )
  const isAggregatedChart =
    context.chartSearch.chart.config.chartType === 'bar-aggr'
  const processedData = useMemo(() => {
    if (!dataSeriesMap) {
      return {
        timeSeriesData: [],
        aggregatedData: [],
        unitMap: new Map(),
      }
    }

    if (isAggregatedChart) {
      const { data, unitMap } = convertToAggregatedData(
        dataSeriesMap,
        context.chartSearch.chart,
      )

      return {
        timeSeriesData: [],
        aggregatedData: data,
        unitMap,
      }
    }

    const { data, unitMap } = convertToTimeSeriesData(
      dataSeriesMap,
      context.chartSearch.chart,
    )

    return {
      timeSeriesData: data,
      aggregatedData: [],
      unitMap,
    }
  }, [context.chartSearch.chart, dataSeriesMap, isAggregatedChart])

  const hasData =
    !!dataSeriesMap &&
    dataSeriesMap.size > 0 &&
    (isAggregatedChart
      ? processedData.aggregatedData.length > 0
      : processedData.timeSeriesData.length > 0)
  const chartCardTitle = getBudgetItemAnalyticsChartCardTitle(
    context.activeTab,
    context.language,
    context.activeTab === 'commitments'
      ? getCommitmentsMetricOptions('YEAR').find(
          (option) =>
            option.value === context.analyticsProps.analyticsView.commitmentsMetric,
        )?.label
      : undefined,
  )
  const currentPeriodType =
    context.analyticsProps.context.currentReportPeriod.type
  const selectedPeriodMarker =
    currentPeriodType === 'YEAR'
      ? context.analyticsProps.context.selectedYear
      : formatBudgetItemAnalyticsPeriodLabel(
          context.analyticsProps.context.currentReportPeriod,
        )

  return (
    <Card className="flex min-h-[620px] flex-col overflow-hidden rounded-[24px] border-border/50">
      <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0 border-b px-5 py-4">
        <div className="space-y-1">
          <CardTitle className="text-lg font-black tracking-tight">
            {chartCardTitle}
          </CardTitle>
          <p className="text-sm text-muted-foreground">
            {context.subjectLabel}
          </p>
        </div>
        <Button asChild variant="ghost" size="icon" className="h-8 w-8 shrink-0 rounded-full">
          <Link
            to="/charts/$chartId"
            params={{ chartId: context.chartSearch.chart.id }}
            search={context.chartSearch}
            preload="intent"
            aria-label={copy.openChartPage}
          >
            <ExternalLink className="h-4 w-4" aria-hidden="true" />
          </Link>
        </Button>
      </CardHeader>
      <CardContent className="flex-1 px-4 py-4 sm:px-5">
        {!isLoadingData && <ChartCoverageNotice dataSeriesMap={dataSeriesMap} />}
        {isLoadingData ? (
          <div className="flex min-h-[500px] items-center justify-center rounded-[20px] border border-border/50 bg-muted/[0.12]">
            <LoadingSpinner text={t`Loading chart data…`} />
          </div>
        ) : dataError ? (
          <div className="flex min-h-[500px] items-center justify-center rounded-[20px] border border-dashed border-status-blocked-fg/30 bg-status-blocked-bg px-6 py-12 text-center text-sm font-medium text-status-blocked-fg">
            {dataError.message}
          </div>
        ) : !hasData ? (
          <div className="flex min-h-[500px] items-center justify-center rounded-[20px] border border-dashed border-border/60 bg-muted/20 px-6 py-12 text-center text-sm font-medium text-muted-foreground">
            {getBudgetItemAnalyticsEmptyStateMessage()}
          </div>
        ) : (
          <div className="rounded-[20px] border border-border/50 bg-muted/[0.12] px-2 py-4 sm:px-4">
            <ChartRenderer
              chart={renderedChart}
              dataMap={dataSeriesMap}
              timeSeriesData={processedData.timeSeriesData}
              aggregatedData={processedData.aggregatedData}
              unitMap={processedData.unitMap}
              height={500}
              isPreview
              xAxisMarker={
                context.analyticsProps.analyticsView.timeframe === 'selected'
                  ? selectedPeriodMarker
                  : undefined
              }
              onXAxisClick={(value) => {
                if (context.analyticsProps.analyticsView.timeframe !== 'selected') {
                  return
                }

                const rawValue = String(value)

                if (currentPeriodType === 'MONTH') {
                  const monthMatch =
                    rawValue.match(/^\d{4}-(0[1-9]|1[0-2])$/) ??
                    rawValue.match(/^(0[1-9]|1[0-2])$/)
                  if (monthMatch) {
                    context.analyticsProps.onPeriodChange?.(monthMatch[1])
                  }
                  return
                }

                if (currentPeriodType === 'QUARTER') {
                  const quarterMatch =
                    rawValue.match(/^\d{4}-(Q[1-4])$/) ??
                    rawValue.match(/^(Q[1-4])$/)
                  if (quarterMatch) {
                    context.analyticsProps.onPeriodChange?.(quarterMatch[1])
                  }
                  return
                }

                const nextYear = Number(rawValue.slice(0, 4))
                if (Number.isFinite(nextYear)) {
                  context.analyticsProps.onYearChange?.(nextYear)
                }
              }}
              onAnnotationPositionChange={NOOP_ANNOTATION_HANDLER}
            />
          </div>
        )}
      </CardContent>
    </Card>
  )
}

function MapSection({ context }: BudgetItemAnalyticsSectionProps) {
  const copy = buildAnalyticsCopy(context.language)
  const navigate = useNavigate()
  const mapSubjectLabel =
    context.seriesLabel.trim().length > 0
      ? context.seriesLabel
      : context.subjectLabel
  const activeMapReportPeriod =
    context.activeTab === 'commitments'
      ? context.commitmentsMapFilter.report_period
      : context.executionMapFilter.report_period
  const entityDetailsQuery = useEntityDetails({
    cui: context.analyticsProps.context.entityCui,
    reportPeriod: context.analyticsProps.context.currentReportPeriod,
    reportType: context.analyticsProps.context.reportType,
    normalization: context.analyticsProps.context.normalization,
    currency: context.analyticsProps.context.currency,
    inflation_adjusted: context.analyticsProps.context.inflationAdjusted,
  })
  const entityMapViewType = useMemo(
    () => getEntityMapViewType(entityDetailsQuery.data),
    [entityDetailsQuery.data],
  )
  const entityGeoJsonQuery = useGeoJsonData(entityMapViewType, {
    enabled: Boolean(entityDetailsQuery.data),
  })
  const entityMapViewport = useMemo(
    () =>
      toMapViewport(
        entityDetailsQuery.data && entityGeoJsonQuery.data
          ? getEntityFeatureInfo(entityDetailsQuery.data, entityGeoJsonQuery.data)
          : null,
      ),
    [entityDetailsQuery.data, entityGeoJsonQuery.data],
  )
  const { mapState, setMapState } = useMapPreviewRuntimeState({
    mapKey: context.mapKey,
    mapStateDefinition: context.mapStateDefinition,
    forceMapActiveView: true,
    reportPeriodOverride: activeMapReportPeriod,
  })

  function handleOpenMapPage() {
    const cloneRef = createMapCloneHandoff({
      mapState: { ...mapState, mapViewType: entityMapViewType },
      mapDescription: context.mapDescription,
    })

    Analytics.capture(Analytics.EVENTS.AdvancedMapAnalyticsCloneHandoffUsed, {
      source: 'budget_item_analytics_modal',
    })

    navigate({
      to: '/maps/editor/new',
      search: { cloneRef },
    })
  }

  return (
    <Card className="flex min-h-[700px] flex-col overflow-hidden rounded-[24px] border-border/50">
      <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0 border-b px-5 py-4">
        <div className="space-y-1">
          <CardTitle className="text-lg font-black tracking-tight">
            {context.mapTitle}
          </CardTitle>
          <p className="text-sm text-muted-foreground">
            {mapSubjectLabel}
          </p>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-8 w-8 shrink-0 rounded-full"
          onClick={handleOpenMapPage}
          aria-label={copy.openMapPage}
          title={copy.openMapPage}
        >
          <ExternalLink className="h-4 w-4" aria-hidden="true" />
        </Button>
      </CardHeader>
      <CardContent className="flex-1 p-0">
        <div className="h-[620px] overflow-hidden xl:h-[700px]">
          <MapAnalyticsWorkspace
            mode="public"
            layout="preview"
            previewContainerClassName="h-full min-h-0 sm:h-full"
            mapState={mapState}
            setMapState={setMapState}
            mapDescription={context.mapDescription}
            capabilities={{ readOnly: true }}
            mobileControlsDefaultCollapsed={true}
            mapViewType={entityMapViewType}
            mapCenterOverride={entityMapViewport?.mapCenter}
            mapZoomOverride={entityMapViewport?.mapZoom}
            onEntityCuiSelect={context.analyticsProps.onEntityCuiChange}
          />
        </div>
      </CardContent>
    </Card>
  )
}

function AnalyticsSelectionChips({ context }: BudgetItemAnalyticsSectionProps) {
  const currentSelection = {
    functionalCode: context.normalizedFunctionalCode,
    economicCode: context.normalizedEconomicCode,
  }

  function handleCodeChange(
    type: BudgetItemAnalyticsCodeType,
    nextValue: string | undefined,
  ) {
    const nextSelection = {
      ...currentSelection,
      ...(type === 'fn'
        ? { functionalCode: nextValue }
        : { economicCode: nextValue }),
    }

    context.analyticsProps.onSelectionChange?.(nextSelection)
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <EditableAnalyticsCodeChip
        language={context.language}
        type="fn"
        value={context.normalizedFunctionalCode}
        onChange={(nextValue) => handleCodeChange('fn', nextValue)}
      />
      <EditableAnalyticsCodeChip
        language={context.language}
        type="ec"
        value={context.normalizedEconomicCode}
        onChange={(nextValue) => handleCodeChange('ec', nextValue)}
      />
    </div>
  )
}

function AnalyticsSelectionLinks({
  language,
}: {
  readonly language: BudgetItemAnalyticsResolvedViewState['language']
}) {
  return (
    <div className="ml-auto flex items-center gap-2">
      <ClassificationExplorerLink language={language} type="fn" />
      <ClassificationExplorerLink language={language} type="ec" />
    </div>
  )
}

export function BudgetItemAnalytics({
  context,
  analyticsView,
  onAnalyticsViewChange,
  onSelectionChange,
  onReportTypeChange,
  onNormalizationChange,
  onInflationAdjustedChange,
  onExpenseTypeChange,
  onYearChange,
  onPeriodChange,
  onEntityCuiChange,
  className,
}: Readonly<BudgetItemAnalyticsProps>) {
  const { resolvedTitle, seriesLabel } = useBudgetItemAnalyticsTitle(context)
  const filters = useMemo(
    () => buildBudgetItemAnalyticsFilters(context, analyticsView),
    [analyticsView, context],
  )
  const viewState = useMemo(
    () =>
      buildBudgetItemAnalyticsViewState({
        resolvedTitle,
        seriesLabel,
        language: context.language,
        context,
        analyticsView,
        normalizedFunctionalCode: filters.normalizedFunctionalCode,
        normalizedEconomicCode: filters.normalizedEconomicCode,
        executionChartFilter: filters.executionChartFilter,
        executionMapFilter: filters.executionMapFilter,
        commitmentsChartFilter: filters.commitmentsChartFilter,
        commitmentsMapFilter: filters.commitmentsMapFilter,
      }),
    [analyticsView, context, filters, resolvedTitle, seriesLabel],
  )

  const resolvedContext = useMemo(
    () => ({
      ...filters,
      ...viewState,
      analyticsProps: {
        context,
        analyticsView,
        onAnalyticsViewChange,
        onSelectionChange,
        onReportTypeChange,
        onNormalizationChange,
        onInflationAdjustedChange,
        onExpenseTypeChange,
        onYearChange,
        onPeriodChange,
        onEntityCuiChange,
        className,
      },
    }),
    [
      analyticsView,
      className,
      context,
      filters,
      onAnalyticsViewChange,
      onEntityCuiChange,
      onExpenseTypeChange,
      onInflationAdjustedChange,
      onNormalizationChange,
      onPeriodChange,
      onSelectionChange,
      onReportTypeChange,
      onYearChange,
      viewState,
    ],
  )

  return (
    <div
      // A grid item in the dialog: without min-w-0 its widest row sets the dialog's width.
      className={cn('flex min-w-0 flex-col', className)}
      data-testid="budget-item-analytics"
    >
      {/* In the analytics dialog this header sits under the dialog's 44 px phone close button. */}
      <div className="border-b px-6 py-5 max-md:pr-14">
        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-muted-foreground">
          {resolvedContext.title}
        </p>
        <h2 className="mt-2 text-2xl font-black tracking-tight">
          {resolvedContext.subjectLabel}
        </h2>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <AnalyticsSelectionChips context={resolvedContext} />
          <AnalyticsSelectionLinks language={resolvedContext.language} />
        </div>
      </div>
      <AnalyticsControls context={resolvedContext} />
      <div className="flex flex-col gap-5 px-6 py-5">
        <div
          className="flex flex-col gap-5"
          data-testid="budget-item-analytics-sections"
        >
          <div className="min-h-0">
            <AnalyticsChartSection context={resolvedContext} />
          </div>
          <div className="min-h-0">
            <MapSection context={resolvedContext} />
          </div>
        </div>
      </div>
    </div>
  )
}
