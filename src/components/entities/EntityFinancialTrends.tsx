import React, { lazy, Suspense, useMemo, useId } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { EntityFinancialTrendsTable } from './EntityFinancialTrendsTable';
import { useInView } from 'react-intersection-observer';
import { ExternalLink } from 'lucide-react';
import { EntityFinancialTrendsSkeleton } from './EntityFinancialTrendsSkeleton'
import {
  ENTITY_FINANCIAL_TRENDS_CARD_CLASS_NAME,
  ENTITY_FINANCIAL_TRENDS_CHART_HEIGHT,
} from './entity-financial-frames';
import { Link } from '@tanstack/react-router';
import { Button } from '@/components/ui/button';
import { buildEntityIncomeExpenseChartLink } from '@/lib/chart-links';
import { Trans } from '@lingui/react/macro';
import { t } from '@lingui/core/macro';
import { AnalyticsSeries } from '@/schemas/charts';
import type { ReportPeriodType } from '@/schemas/reporting';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import type { NormalizationOptions } from '@/lib/normalization';
import { normalizeNormalizationOptions } from '@/lib/normalization';
import { getNormalizationUnit } from '@/lib/utils';
import { NormalizationModeSelect } from '@/components/normalization/normalization-mode-select';
import { ChartCoverageNotice } from '@/components/charts/components/chart-coverage-notice';

export interface EntityFinancialTrendsProps {
  entityCui?: string;
  incomeTrend?: AnalyticsSeries | null;
  expenseTrend?: AnalyticsSeries | null;
  balanceTrend?: AnalyticsSeries | null;
  currentYear: number;
  entityName: string;
  normalizationOptions: NormalizationOptions;
  /** The API's CPI base year, for real values' unit (`EntityDetailsData.cpiBaseYear`). */
  realBaseYear?: number | null;
  onNormalizationChange?: (next: NormalizationOptions) => void;
  allowPerCapita?: boolean;
  onYearChange?: (year: number) => void;
  isLoading?: boolean;
  periodType?: ReportPeriodType;
  onSelectPeriod?: (label: string) => void;
  selectedQuarter?: string;
  selectedMonth?: string;
  onPrefetchPeriod?: (label: string) => void;
  onCancelPrefetchPeriod?: () => void;
  showControls?: boolean;
  showChartEditorLink?: boolean;
  /** The newest year with all twelve months loaded (`EntityDetailsData.latestCompleteYear`); absent, the calendar marks partial years. */
  latestCompleteYear?: number | null;
}

const Plot = lazy(() => import('./entity-financial-trends-plot').then(({ EntityFinancialTrendsPlot }) => ({ default: EntityFinancialTrendsPlot })));

const EntityFinancialTrendsComponent: React.FC<EntityFinancialTrendsProps> = ({
  entityCui,
  incomeTrend,
  expenseTrend,
  balanceTrend,
  currentYear,
  entityName,
  normalizationOptions,
  realBaseYear,
  onNormalizationChange,
  allowPerCapita = false,
  onYearChange,
  isLoading,
  periodType = 'YEAR',
  onSelectPeriod,
  selectedQuarter,
  selectedMonth,
  onPrefetchPeriod,
  onCancelPrefetchPeriod,
  showControls = true,
  showChartEditorLink = true,
  latestCompleteYear,
}) => {
  const { ref, inView } = useInView({ triggerOnce: true, rootMargin: '400px', fallbackInView: true });
  // The chart is named by the card's title: recharts gives its surface role="application", which needs a name.
  const titleId = useId();
  const normalized = normalizeNormalizationOptions(normalizationOptions)
  const unit = getNormalizationUnit({ normalization: normalized.normalization, currency: normalized.currency, show_period_growth: normalized.show_period_growth, inflation_adjusted: normalized.inflation_adjusted, real_base_year: realBaseYear })
  const showPeriodGrowth = normalized.show_period_growth

  const trendsAvailable = incomeTrend?.data.length || expenseTrend?.data.length || balanceTrend?.data.length;

  const incomeExpenseChartLink = useMemo(
    () =>
      entityCui
        ? buildEntityIncomeExpenseChartLink(entityCui, entityName, normalizationOptions)
        : null,
    [entityCui, entityName, normalizationOptions],
  );

  // The chart's original unmeasured box, including in the server HTML.
  const chartFrame = <div style={{ width: '100%', height: ENTITY_FINANCIAL_TRENDS_CHART_HEIGHT }} />;

  if (isLoading) {
    return <EntityFinancialTrendsSkeleton />;
  }

  return (
    <Card className={ENTITY_FINANCIAL_TRENDS_CARD_CLASS_NAME} data-testid="entity-financial-trends-card">
      <CardHeader>
        <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-4 w-full">
          <CardTitle className="flex items-center gap-2">
            <span id={titleId}><Trans>Financial Trends</Trans></span>
            {showChartEditorLink && incomeExpenseChartLink ? (
              <Button asChild variant="ghost" size="icon" className="h-7 w-7 ml-1" aria-label={t`Open in chart editor`}>
                <Link to={incomeExpenseChartLink.to} params={incomeExpenseChartLink.params as unknown as { chartId: string }} search={incomeExpenseChartLink.search as unknown as Record<string, string>} preload="intent">
                  <ExternalLink className="h-4 w-4" />
                </Link>
              </Button>
            ) : null}
          </CardTitle>
          {showControls ? (
            <div className="flex items-center gap-3">
              <Checkbox
                id="entity-growth-toggle"
                checked={showPeriodGrowth}
                onCheckedChange={(checked) => {
                  onNormalizationChange?.({
                    ...normalizationOptions,
                    show_period_growth: Boolean(checked),
                  })
                }}
              />
              <Label htmlFor="entity-growth-toggle" className="text-xs text-muted-foreground cursor-pointer">
                <Trans>Show growth (%)</Trans>
              </Label>

              <NormalizationModeSelect
                value={normalized.normalization as 'total' | 'per_capita' | 'percent_gdp' | 'total_euro' | 'per_capita_euro'}
                allowPerCapita={allowPerCapita}
                onChange={(nextNormalization) => {
                  onNormalizationChange?.({
                    ...normalizationOptions,
                    normalization: nextNormalization,
                    inflation_adjusted: nextNormalization === 'percent_gdp' ? false : normalizationOptions.inflation_adjusted,
                  })
                }}
                triggerClassName="h-8 text-xs"
                className="w-[180px]"
              />
            </div>
          ) : null}
        </div>
      </CardHeader>
      <CardContent ref={ref} className="pt-6">
        <ChartCoverageNotice dataSeriesMap={new Map(
          [incomeTrend, expenseTrend, balanceTrend]
            .filter((series): series is AnalyticsSeries => series != null)
            .map(series => [series.seriesId, series]),
        )} />
        {!trendsAvailable ? (
          <p className="text-center text-slate-500 dark:text-slate-400 py-4"><Trans>No data available to display financial evolution.</Trans></p>
        ) : inView ? (
          <Suspense fallback={chartFrame}>
            <Plot
              incomeTrend={incomeTrend}
              expenseTrend={expenseTrend}
              balanceTrend={balanceTrend}
              currentYear={currentYear}
              onYearChange={onYearChange}
              periodType={periodType}
              onSelectPeriod={onSelectPeriod}
              selectedQuarter={selectedQuarter}
              selectedMonth={selectedMonth}
              onPrefetchPeriod={onPrefetchPeriod}
              onCancelPrefetchPeriod={onCancelPrefetchPeriod}
              latestCompleteYear={latestCompleteYear}
              titleId={titleId}
              unit={unit}
            />
          </Suspense>
        ) : chartFrame}
        {/* The chart's figures as a table, in the server's HTML (SEO pilot, SEO-013), at the foot of the chart's own
            card: opening it grows the card rather than a second box under it (owner, 5 Dec 2026). */}
        <EntityFinancialTrendsTable
          incomeTrend={incomeTrend}
          expenseTrend={expenseTrend}
          balanceTrend={balanceTrend}
          normalizationOptions={normalizationOptions}
          realBaseYear={realBaseYear}
          latestCompleteYear={latestCompleteYear}
        />
      </CardContent>
    </Card>
  );
};

function areSeriesEqual(a?: AnalyticsSeries | null, b?: AnalyticsSeries | null): boolean {
  if (!a && !b) return true
  if (!a || !b) return false
  if (JSON.stringify(a.missingPeriods ?? []) !== JSON.stringify(b.missingPeriods ?? [])) return false
  const ad = a.data || []
  const bd = b.data || []
  if (ad.length !== bd.length) return false
  for (let i = 0; i < ad.length; i++) {
      const ap = ad[i] as { x: string | number; y: number | null }
      const bp = bd[i] as { x: string | number; y: number | null }
    if (String(ap.x) !== String(bp.x) || ap.y !== bp.y) return false
  }
  return true
}

function arePropsEqual(prev: EntityFinancialTrendsProps, next: EntityFinancialTrendsProps): boolean {
  return (
    areSeriesEqual(prev.incomeTrend, next.incomeTrend) &&
    areSeriesEqual(prev.expenseTrend, next.expenseTrend) &&
    areSeriesEqual(prev.balanceTrend, next.balanceTrend) &&
    prev.currentYear === next.currentYear &&
    prev.entityCui === next.entityCui &&
    prev.entityName === next.entityName &&
    prev.normalizationOptions.normalization === next.normalizationOptions.normalization &&
    prev.normalizationOptions.currency === next.normalizationOptions.currency &&
    prev.normalizationOptions.inflation_adjusted === next.normalizationOptions.inflation_adjusted &&
    prev.normalizationOptions.show_period_growth === next.normalizationOptions.show_period_growth &&
    (prev.periodType ?? 'YEAR') === (next.periodType ?? 'YEAR') &&
    prev.selectedQuarter === next.selectedQuarter &&
    prev.selectedMonth === next.selectedMonth &&
    prev.showControls === next.showControls &&
    prev.allowPerCapita === next.allowPerCapita &&
    prev.onYearChange === next.onYearChange &&
    prev.onSelectPeriod === next.onSelectPeriod &&
    prev.onNormalizationChange === next.onNormalizationChange &&
    prev.onPrefetchPeriod === next.onPrefetchPeriod &&
    prev.onCancelPrefetchPeriod === next.onCancelPrefetchPeriod &&
    prev.showChartEditorLink === next.showChartEditorLink &&
    prev.latestCompleteYear === next.latestCompleteYear &&
    // A base year that arrives later (a recovered CPI read) changes the axis and tooltip unit.
    (prev.realBaseYear ?? null) === (next.realBaseYear ?? null) &&
    !!prev.isLoading === !!next.isLoading
  )
}

export const EntityFinancialTrends = React.memo(EntityFinancialTrendsComponent, arePropsEqual);
