import { populationMethodologyReference } from '@/lib/population-methodology';
import { neutralizeSpreadsheetFormula } from '@/lib/spreadsheet-formula'
import { lazy, Suspense, useMemo, useState, useEffect, useCallback } from 'react'
import { createLazyFileRoute, getRouteApi } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { EntityAnalyticsFilter as EntityAnalyticsFilterPanel } from '@/components/filters/EntityAnalyticsFilter'
import { useEntityAnalyticsFilter } from '@/hooks/useEntityAnalyticsFilter'
import { fetchEntityAnalytics, fetchCompleteAggregatedLineItems, entityRankingFilter } from '@/lib/api/entity-analytics'
import { BudgetAnalyticsError } from '@/components/entity-analytics/BudgetAnalyticsError'
import { EntityAnalyticsTable } from '@/components/entity-analytics/EntityAnalyticsTable'
import type { EntityAnalyticsDataPoint } from '@/schemas/entity-analytics'
import { Button } from '@/components/ui/button'
import { Pagination } from '@/components/ui/pagination'
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { SlidersHorizontal } from 'lucide-react'
import { useTablePreferences } from '@/hooks/useTablePreferences'
import { EntityAnalyticsLayout } from '@/components/entity-analytics/EntityAnalyticsLayout'
import { AnalyticsFilterType } from '@/schemas/charts'
import { EntityAnalyticsLineItemsSkeleton } from '@/components/entity-analytics/EntityAnalyticsLineItemsSkeleton'
import { generateHash } from '@/lib/utils'
import { Analytics } from '@/lib/analytics'
import { Trans } from '@lingui/react/macro'
import { t } from '@lingui/core/macro'
import { FloatingQuickNav } from '@/components/ui/FloatingQuickNav'
import { useUserCurrency } from '@/lib/hooks/useUserCurrency'
import { useUserInflationAdjusted } from '@/lib/hooks/useUserInflationAdjusted'
import { resolveEntityAnalyticsFilter, entityAnalyticsQueryOptions } from '@/lib/entity-analytics-query'
import { SignInToSeeMore } from '@/components/auth/sign-in-to-see-more'
import { useAuthScope, useHoldLaterPage, usePagingGate } from '@/components/auth/use-paging-gate'
import { isAuthRequired } from '@/lib/api/auth-required'
import type { AuthScope } from '@/lib/auth/auth-scope'
import { singleYear } from '@/features/public-institutions/lib/public-institutions-selection'

export const Route = createLazyFileRoute('/entity-analytics')({
  component: EntityAnalyticsPage,
})

// The line-items view (its treemap, the classification trees and motion)
// loads when it is chosen: the page opens on the table.
const EntityAnalyticsLineItems = lazy(() =>
  import('@/components/entity-analytics/EntityAnalyticsLineItems').then((module) => ({ default: module.EntityAnalyticsLineItems })),
)
const EntityAnalyticsTreemap = lazy(() =>
  import('@/components/entity-analytics/EntityAnalyticsTreemap').then((module) => ({ default: module.EntityAnalyticsTreemap })),
)

function EntityAnalyticsPage() {
  const { filter, sortBy, sortOrder, setSorting, page, pageSize, setPagination, resetFilter, view, treemapPrimary, treemapDepth, setTreemapPrimary, setTreemapDepth, treemapPath, setTreemapPath, transferFilter, setTransferFilter } = useEntityAnalyticsFilter()
  const [exporting, setExporting] = useState(false)
  const [lineItemsGroupBy, setLineItemsGroupBy] = useState<'fn' | 'ec'>(
    filter.account_category === 'vn' ? 'fn' : (treemapPrimary ?? 'fn')
  )
  const { entityAnalyticsPreferences } = getRouteApi('/entity-analytics').useRouteContext()
  const [userCurrency] = useUserCurrency(entityAnalyticsPreferences.currency)
  const [userInflationAdjusted] = useUserInflationAdjusted(entityAnalyticsPreferences.inflationAdjusted)
  const effectiveFilter = resolveEntityAnalyticsFilter(filter, { currency: userCurrency, inflationAdjusted: userInflationAdjusted })
  const effectiveCurrency = effectiveFilter.currency!
  // A later page is a signed-in visitor's (owner, 1 December 2026): until the browser knows the visitor is
  // signed in (the server render, hydration, an anonymous visitor) the first page is read; the address keeps the page asked.
  const readPage = useHoldLaterPage(page > 1) ? 1 : page
  const asked = useQuery({
    ...entityAnalyticsQueryOptions({ filter: effectiveFilter, sortBy, sortOrder, page: readPage, pageSize }),
    enabled: view === 'table',
  })
  // A later page the API refused (a session it no longer accepts): the first page stands in, with the sign-in control.
  const laterRefused = readPage > 1 && isAuthRequired(asked.error)
  const firstPage = useQuery({
    ...entityAnalyticsQueryOptions({ filter: effectiveFilter, sortBy, sortOrder, page: 1, pageSize }),
    enabled: view === 'table' && laterRefused,
  })
  const { data, isLoading, error } = laterRefused ? firstPage : asked
  const shownPage = laterRefused ? 1 : readPage
  const offset = (shownPage - 1) * pageSize
  const totalCount = data?.pageInfo?.totalCount ?? 0
  const pageGate = usePagingGate({ hasMore: shownPage * pageSize < totalCount, error: asked.error })
  // The whole list as a file is a signed-in visitor's. A refusal turns the button into the sign-in control,
  // for the identity it was made for only.
  const [exportRefusal, setExportRefusal] = useState<{ readonly scope: AuthScope; readonly error: unknown } | null>(null)
  const authScope = useAuthScope()
  const exportGate = usePagingGate({ hasMore: totalCount > 0, error: exportRefusal?.scope === authScope ? exportRefusal.error : null })
  const filterHash = generateHash(JSON.stringify(effectiveFilter))
  const normalizedTreemapPrimary: 'fn' | 'ec' = filter.account_category === 'vn' ? 'fn' : (treemapPrimary ?? 'fn')

  const handleActivePrimaryChange = useCallback((primary: 'fn' | 'ec') => {
    setLineItemsGroupBy(filter.account_category === 'vn' ? 'fn' : primary)
  }, [filter.account_category])

  useEffect(() => {
    if (filter.account_category === 'vn' && treemapPrimary === 'ec') {
      setTreemapPrimary('fn')
      return
    }
    setLineItemsGroupBy(normalizedTreemapPrimary)
  }, [filter.account_category, normalizedTreemapPrimary, setTreemapPrimary, treemapPrimary])

  const mapViewType = useMemo<'UAT' | 'County'>(() => {
    if ((filter.county_codes?.length ?? 0) > 0) return 'County'
    if (filter.entity_types?.includes('admin_county_council')) return 'County'
    if (filter.is_uat === true) return 'UAT'
    if ((filter.uat_ids?.length ?? 0) > 0) return 'UAT'
    return 'UAT'
  }, [filter.county_codes, filter.entity_types, filter.is_uat, filter.uat_ids])

  const { data: aggregatedData, isLoading: isLoadingAggregated, error: errorAggregated } = useQuery({
    queryKey: ['native-aggregatedLineItems', filterHash],
    queryFn: ({ signal }) => fetchCompleteAggregatedLineItems(effectiveFilter, signal),
    staleTime: 1000 * 60 * 5, // 5 minutes
    enabled: view === 'line-items',
  });

  const nodes: readonly EntityAnalyticsDataPoint[] = data?.nodes ?? []

  const { density, setDensity, columnVisibility, setColumnVisibility, columnPinning, setColumnPinning, columnSizing, setColumnSizing, columnOrder, setColumnOrder, currencyFormat, setCurrencyFormat } = useTablePreferences('entity-analytics', {
    columnVisibility: {
      entity_name: true,
      county_name: true,
      population: true,
      per_capita_amount: true,
      total_amount: true,
    }
  }, { serverRendered: true })

  const handleExportCsv = async () => {
    try {
      setExporting(true)
      const total = data?.pageInfo?.totalCount ?? 0
      const pageSizeBatch = 500
      const all: EntityAnalyticsDataPoint[] = []
      for (let fetched = 0; fetched < total; fetched += pageSizeBatch) {
        const batch = await fetchEntityAnalytics({
          forExport: true,
          filter: entityRankingFilter(normalizeFilterForSort(effectiveFilter, sortBy)),
          sort: sortBy ? { by: mapColumnIdToSortBy(sortBy), order: (normalizeOrder(sortOrder) as 'asc' | 'desc') } : undefined,
          limit: pageSizeBatch,
          offset: fetched,
        })
        if (batch.pageInfo.totalCount !== total || batch.nodes.length === 0) {
          throw new Error('The results changed during export. Refresh and try again.')
        }
        all.push(...batch.nodes)
        if (!batch.pageInfo?.hasNextPage) break
      }
      if (all.length !== total || new Set(all.map((row) => row.entity_cui)).size !== total) {
        throw new Error('The export is incomplete. Refresh and try again.')
      }
      const header = [
        'entity_cui',
        'entity_name',
        'entity_type',
        'county_code',
        'county_name',
        'population',
        'total_amount',
        'per_capita_amount',
        'population_methodology',
      ]
      // The text cells guarded against spreadsheet formulas; the numbers written as they are.
      const rows = all.map((d, index) => [
        neutralizeSpreadsheetFormula(d.entity_cui),
        neutralizeSpreadsheetFormula(d.entity_name),
        neutralizeSpreadsheetFormula(d.entity_type ?? ''),
        neutralizeSpreadsheetFormula(d.county_code ?? ''),
        neutralizeSpreadsheetFormula(d.county_name ?? ''),
        String(d.population ?? ''),
        String(d.total_amount),
        d.per_capita_amount == null ? '' : String(d.per_capita_amount),
        index === 0 ? populationMethodologyReference() : '',
      ])
      const csv = [header, ...rows]
        .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))
        .join('\n')
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = 'entity-analytics.csv'
      a.click()
      URL.revokeObjectURL(url)
      // TEL-001: how many rows, not a hash of the filter (a hash gives back a code that differs from the defaults).
      Analytics.capture(Analytics.EVENTS.EntityAnalyticsExportCsv, { rows: all.length })
    } catch (error) {
      // A batch the API refused for want of a signed-in visitor: the button becomes the sign-in control.
      if (isAuthRequired(error)) setExportRefusal({ scope: authScope, error })
      else console.error('Failed to export CSV:', error)
    } finally {
      setExporting(false)
    }
  }

  return (
    <div className="container mx-auto py-4 px-2 md:px-6 max-w-full">
      <EntityAnalyticsLayout
        filters={<EntityAnalyticsFilterPanel currency={effectiveCurrency} normalization={effectiveFilter.normalization} />}
        subtitle={t`Analyze aggregated values per entity and explore top entities.`}
      >
        <FloatingQuickNav
          className=""
          mapViewType={mapViewType}
          mapActive
          chartActive
          filterInput={effectiveFilter}
        />
        <div className="flex justify-end">
          {/* EntityAnalyticsViewToggle removed, now handled within filter */}
        </div>
        {error && isAuthRequired(error) ? (
          <div className="p-6 flex items-center justify-center">
            <SignInToSeeMore state={pageGate === 'renew' ? 'renew' : 'sign-in'} />
          </div>
        ) : error ? (
          <div className="p-6 flex items-center justify-center h-64">
            <div className="text-center">
              <h3 className="font-medium text-red-500"><Trans>Error loading analytics</Trans></h3>
              <BudgetAnalyticsError error={error instanceof Error ? error : new Error(t`Unknown error`)} />
            </div>
          </div>
        ) : view === 'table' ? (
          <div className="space-y-4">
            <div className="flex items-center justify-end gap-2">
              <Button variant="ghost" size="sm" onClick={() => resetFilter()}><Trans>Clear filters</Trans></Button>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" size="sm" className="gap-2">
                    <SlidersHorizontal className="w-4 h-4" />
                    <Trans>View</Trans>
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56">
                  <DropdownMenuLabel><Trans>Density</Trans></DropdownMenuLabel>
                  <DropdownMenuCheckboxItem checked={density === 'comfortable'} onCheckedChange={() => setDensity('comfortable')}><Trans>Comfortable</Trans></DropdownMenuCheckboxItem>
                  <DropdownMenuCheckboxItem checked={density === 'compact'} onCheckedChange={() => setDensity('compact')}><Trans>Compact</Trans></DropdownMenuCheckboxItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuLabel><Trans>Currency</Trans></DropdownMenuLabel>
                  <DropdownMenuCheckboxItem checked={currencyFormat === 'standard'} onCheckedChange={() => setCurrencyFormat('standard')}><Trans>Standard</Trans></DropdownMenuCheckboxItem>
                  <DropdownMenuCheckboxItem checked={currencyFormat === 'compact'} onCheckedChange={() => setCurrencyFormat('compact')}><Trans>Compact</Trans></DropdownMenuCheckboxItem>
                  <DropdownMenuCheckboxItem checked={currencyFormat === 'both'} onCheckedChange={() => setCurrencyFormat('both')}><Trans>Both</Trans></DropdownMenuCheckboxItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuLabel><Trans>Columns</Trans></DropdownMenuLabel>
                  <DropdownMenuCheckboxItem checked={columnVisibility.entity_name !== false} onCheckedChange={(v) => setColumnVisibility((p: Record<string, boolean>) => ({ ...p, entity_name: Boolean(v) }))}><Trans>Entity</Trans></DropdownMenuCheckboxItem>
                  <DropdownMenuCheckboxItem checked={columnVisibility.county_name !== false} onCheckedChange={(v) => setColumnVisibility((p: Record<string, boolean>) => ({ ...p, county_name: Boolean(v) }))}><Trans>County</Trans></DropdownMenuCheckboxItem>
                  <DropdownMenuCheckboxItem checked={columnVisibility.population !== false} onCheckedChange={(v) => setColumnVisibility((p: Record<string, boolean>) => ({ ...p, population: Boolean(v) }))}><Trans>Population</Trans></DropdownMenuCheckboxItem>
                  <DropdownMenuCheckboxItem checked={columnVisibility.per_capita_amount !== false} onCheckedChange={(v) => setColumnVisibility((p: Record<string, boolean>) => ({ ...p, per_capita_amount: Boolean(v) }))}><Trans>Per Capita</Trans></DropdownMenuCheckboxItem>
                  <DropdownMenuCheckboxItem checked={columnVisibility.total_amount !== false} onCheckedChange={(v) => setColumnVisibility((p: Record<string, boolean>) => ({ ...p, total_amount: Boolean(v) }))}><Trans>Total Amount</Trans></DropdownMenuCheckboxItem>
                </DropdownMenuContent>
              </DropdownMenu>
              {exportGate === 'sign-in' || exportGate === 'renew' ? (
                <SignInToSeeMore state={exportGate} />
              ) : (
                <Button variant="outline" size="sm" disabled={exporting || totalCount === 0 || exportGate === 'pending'} onClick={handleExportCsv}>{exporting ? t`Exporting…` : t`Export CSV`}</Button>
              )}
            </div>
            <EntityAnalyticsTable
              data={nodes}
              isLoading={isLoading}
              sortBy={sortBy}
              sortOrder={sortOrder as 'asc' | 'desc' | undefined}
              onSortChange={(by, order) => setSorting(by, order)}
              density={density}
              columnVisibility={columnVisibility}
              onColumnVisibilityChange={setColumnVisibility}
              columnPinning={columnPinning}
              onColumnPinningChange={setColumnPinning}
              columnSizing={columnSizing}
              onColumnSizingChange={setColumnSizing}
              columnOrder={columnOrder}
              onColumnOrderChange={setColumnOrder}
              currencyFormat={currencyFormat}
              rowNumberStart={offset}
              normalization={effectiveFilter.normalization}
              currency={effectiveFilter.currency}
              year={singleYear(effectiveFilter.report_period)}
            />
            {totalCount ? (
              <Pagination
                currentPage={shownPage}
                pageSize={pageSize}
                totalCount={totalCount}
                onPageChange={(p: number) => setPagination(p)}
                onPageSizeChange={(s: number) => setPagination(1, s)}
                isLoading={isLoading}
                pageSizeOptions={[25, 50, 100]}
                gate={pageGate}
              />
            ) : null}
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            <Suspense fallback={<EntityAnalyticsLineItemsSkeleton />}>
            <EntityAnalyticsTreemap
              filter={effectiveFilter}
              data={aggregatedData}
              isLoading={isLoadingAggregated}
              initialPrimary={normalizedTreemapPrimary}
              initialDepth={treemapDepth ?? 'chapter'}
              onPrimaryChange={setTreemapPrimary}
              onActivePrimaryChange={handleActivePrimaryChange}
              onDepthChange={setTreemapDepth}
              treemapPath={treemapPath}
              onTreemapPathChange={setTreemapPath}
            />
            <EntityAnalyticsLineItems
              filter={effectiveFilter}
              title={filter.account_category === 'vn' ? t`Income` : t`Expenses`}
              groupBy={lineItemsGroupBy}
              data={aggregatedData}
              isLoading={isLoadingAggregated}
              error={errorAggregated as Error | null}
              transferFilter={transferFilter}
              onTransferFilterChange={setTransferFilter}
            />
            </Suspense>
          </div>
        )}
      </EntityAnalyticsLayout>
    </div>
  )
}

function mapColumnIdToSortBy(columnId: string): string {
  switch (columnId) {
    case 'entity_name':
      return 'entity_name'
    case 'entity_type':
      return 'entity_type'
    case 'county_name':
      return 'county_code'
    case 'population':
      return 'population'
    case 'amount':
      return 'amount'
    case 'total_amount':
      return 'total_amount'
    case 'per_capita_amount':
      return 'per_capita_amount'
    default:
      return columnId
  }
}

function normalizeOrder(order?: string): 'asc' | 'desc' {
  if (!order) return 'desc'
  return order.toLowerCase() === 'asc' ? 'asc' : 'desc'
}

function normalizeFilterForSort(filter: AnalyticsFilterType, sortBy?: string) {
  // Ensure the server interprets `amount` according to normalization:
  // - if sorting explicitly by `amount`, we let the API map it based on normalization
  // - otherwise pass filter as-is
  if (!sortBy) return filter
  return filter
}
