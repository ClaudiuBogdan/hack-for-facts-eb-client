import React from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { cn, formatCurrency, formatNumber, getNormalizationUnit } from '@/lib/utils';
import { ArrowDownRight, ArrowUpRight, Minus, TrendingDown, TrendingUp, Scale } from 'lucide-react';
import { EntityFinancialSummarySkeleton } from './EntityFinancialSummarySkeleton';
import {
  getEntityFinancialSummaryClassNames,
  type EntityFinancialSummaryDensity,
} from './entity-financial-frames';
import { t } from '@lingui/core/macro';
import type { NormalizationOptions } from '@/lib/normalization';
import { normalizeNormalizationOptions } from '@/lib/normalization';
import { Badge } from '@/components/ui/badge';
import { partialPeriodLabel } from './partial-year';

interface EntityFinancialSummaryCardProps {
  title: string;
  value: number | null | undefined;
  icon?: React.ElementType;
  periodLabel: string;
  color: string;
  format: 'currency' | 'percent';
  currency: 'RON' | 'EUR' | 'USD';
  /** The value's unit from `getNormalizationUnit`: „RON", „RON/locuitor (real 2025)"… */
  unit: string;
  trend?: EntityFinancialSummaryTrend;
  trendLabel?: string;
  density?: EntityFinancialSummaryDensity;
  metricKind: EntityFinancialSummaryMetricKind;
  readonly isRefreshing?: boolean;
  readonly partial?: boolean;
  /** A quiet line under the amount; `showNote` reserves it (empty) so the cards in a row keep one height. */
  readonly note?: React.ReactNode;
  readonly showNote?: boolean;
  /** The amount is being worked out (the transfers' rows still loading): a pulse, never the old figure. */
  readonly pending?: boolean;
}

export type EntityFinancialSummaryTrend = {
  readonly currentValue: number | null | undefined;
  readonly previousValue: number | null | undefined;
}

export type { EntityFinancialSummaryDensity } from './entity-financial-frames';
export type EntityFinancialSummaryMetricKind = 'income' | 'expenses' | 'balance'

type TrendIndicator = {
  readonly direction: 'up' | 'down' | 'flat';
  readonly percentage: number | null;
}

function resolveTrendIndicator(
  trend: EntityFinancialSummaryTrend | undefined,
): TrendIndicator | null {
  if (!trend) return null;

  const currentValue = Number(trend.currentValue);
  const previousValue = Number(trend.previousValue);

  if (!Number.isFinite(currentValue) || !Number.isFinite(previousValue)) {
    return null;
  }

  const difference = currentValue - previousValue;
  const direction =
    difference > 0 ? 'up' : difference < 0 ? 'down' : 'flat';

  if (previousValue === 0) {
    return {
      direction,
      percentage: null,
    };
  }

  return {
    direction,
    percentage: Math.abs((difference / previousValue) * 100),
  };
}

function TrendBadge({
  trend,
  trendLabel,
  metricKind,
  className,
}: {
  readonly trend?: EntityFinancialSummaryTrend
  readonly trendLabel?: string
  readonly metricKind: EntityFinancialSummaryMetricKind
  readonly className?: string
}) {
  const indicator = resolveTrendIndicator(trend);

  if (!indicator || indicator.percentage === null) {
    return null;
  }

  const Icon =
    indicator.direction === 'up'
      ? ArrowUpRight
      : indicator.direction === 'down'
        ? ArrowDownRight
        : Minus;
  const usesPositiveTone =
    indicator.direction === 'flat'
      ? false
      : metricKind === 'expenses'
        ? indicator.direction === 'down'
        : indicator.direction === 'up'
  const badgeClassName =
    indicator.direction === 'flat'
      ? 'border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
      : usesPositiveTone
      ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300'
      : 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300';
  const prefix =
    indicator.direction === 'up'
      ? '+'
      : indicator.direction === 'down'
        ? '-'
        : '';

  return (
    <Badge variant="outline" className={cn(badgeClassName, className)}>
      <Icon className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
      {prefix}
      {formatNumber(indicator.percentage, 'standard')}% {trendLabel ?? t`YoY`}
    </Badge>
  );
}

/** The amount with its whole unit: „8,51 mil. RON/locuitor (real 2025)". The unit starts with the currency. */
const formatDisplayValue = (
  value: number | null | undefined,
  notation: 'compact' | 'standard',
  format: 'currency' | 'percent',
  currency: 'RON' | 'EUR' | 'USD',
  unit: string,
): string => {
  if (value === null || value === undefined) return 'N/A';
  if (format === 'percent') return `${formatNumber(value, notation)}%`;
  return `${formatCurrency(value, notation, currency)}${unit.slice(currency.length)}`;
};

const iconColorMap: Record<string, string> = {
  green: 'text-green-500 dark:text-green-400',
  red: 'text-red-500 dark:text-red-400',
  blue: 'text-blue-500 dark:text-blue-400',
};

function toCompactDesktopTitle(title: string): string {
  return title
    .replace(/^Total\s+/i, '')
    .replace(/^Totalul\s+/i, '')
    .trim()
}

export const EntityFinancialSummaryCard: React.FC<EntityFinancialSummaryCardProps> = ({ title, value, icon: Icon, color, periodLabel, currency, format, unit, trend, trendLabel, density = 'default', metricKind, isRefreshing, partial = false, note, showNote = false, pending = false }) => {
  const showPendingAmount = isRefreshing && value == null;
  const displayValueCompact = showPendingAmount ? '—' : formatDisplayValue(value, 'compact', format, currency, unit);
  const displayValueStandard = showPendingAmount ? '—' : formatDisplayValue(value, 'standard', format, currency, unit);
  const iconColor = iconColorMap[color] ?? 'text-slate-500 dark:text-slate-400';
  const isCompactDesktop = density === 'compact-desktop';
  const compactDesktopTitle = toCompactDesktopTitle(title);
  const yearLabel = periodLabel.replace(/^(\d{4}) YTD$/, '$1');
  const compactPeriodLabel = partial ? partialPeriodLabel(yearLabel) : yearLabel;
  // The compact card sets the amount large and its unit under it, in every language (an amount alone is no figure).
  const compactCurrencyValueParts =
    isCompactDesktop && format === 'currency' && !showPendingAmount && !pending && value != null
      ? { amountLabel: formatNumber(value, 'compact'), unitLabel: unit }
      : null
  const frameClassNames = getEntityFinancialSummaryClassNames(density)

  return (
    <Card className={frameClassNames.card}>
      <CardHeader className={frameClassNames.header}>
        {isCompactDesktop ? (
          <div className="w-full">
            <div className="flex flex-col items-start gap-0 text-left sm:gap-0.5 lg:flex-1">
              <CardTitle className="text-balance text-left text-[10px] font-medium leading-tight text-muted-foreground sm:text-sm">
                {compactDesktopTitle}
              </CardTitle>
              <p className="text-left text-[9px] font-medium tracking-wide text-muted-foreground/70 tabular-nums sm:text-xs">
                {compactPeriodLabel}
              </p>
            </div>
          </div>
        ) : (
          <>
            <CardTitle
              className="text-balance text-center text-sm font-medium leading-snug text-slate-700 dark:text-slate-300"
            >
              {/* A partial year's words carry their own brackets: „Venituri · 2026 (parțial)”, not nested ones. */}
              {partial ? `${title} · ${compactPeriodLabel}` : `${title} (${periodLabel})`}
            </CardTitle>
            {Icon && (
              <Icon
                className={`h-5 w-5 shrink-0 ${iconColor}`}
              />
            )}
          </>
        )}
      </CardHeader>
      <CardContent className={cn(frameClassNames.content, isRefreshing && 'opacity-65')}>
        <div className={cn(isCompactDesktop && 'flex w-full min-w-0 items-baseline lg:min-h-[3rem]')}>
          {pending ? (
            <p className={cn('flex max-w-full flex-col items-center', isCompactDesktop && 'min-w-0 w-full items-start')}>
              {/* The amount's own line box: text-base, sm:text-2xl and xl:text-[1.75rem] at leading-tight. */}
              <span data-testid="summary-card-pending" aria-hidden="true" className="inline-block h-5 w-20 animate-pulse rounded-md bg-muted sm:h-[1.875rem] xl:h-[2.1875rem]" />
              <span className={cn('mt-1 text-sm font-semibold text-muted-foreground', isCompactDesktop && 'mt-0.5 text-[10px] sm:mt-1 sm:text-sm')}>{unit}</span>
            </p>
          ) : compactCurrencyValueParts ? (
            <p
              className={cn(
                'text-center text-3xl font-bold leading-none text-foreground sm:text-3xl',
                'flex max-w-full flex-col items-center',
                isCompactDesktop &&
                  'min-w-0 w-full items-start text-left leading-tight tabular-nums text-base sm:text-2xl lg:text-2xl xl:text-[1.75rem]',
              )}
            >
              <span className="min-w-0">{compactCurrencyValueParts.amountLabel}</span>
              <span className={cn(
                // A long unit („RON/locuitor (real 2025)") wraps at its spaces on a phone's third of a row.
                'mt-1 text-sm font-semibold text-muted-foreground',
                isCompactDesktop && 'mt-0.5 text-[10px] sm:mt-1 sm:text-sm',
              )}>
                {compactCurrencyValueParts.unitLabel}
              </span>
            </p>
          ) : (
            <p
              className={cn(
                'text-center text-3xl font-bold leading-none text-foreground sm:text-3xl',
                isCompactDesktop &&
                  'min-w-0 w-full text-left leading-tight tabular-nums text-base sm:text-2xl lg:text-2xl xl:text-[1.75rem]',
              )}
            >
              {displayValueCompact}
            </p>
          )}
        </div>
        {showNote ? (
          <p data-testid="summary-card-note" className={cn('mt-1 min-h-4 text-xs leading-tight text-muted-foreground', isCompactDesktop && 'self-start text-[10px] sm:text-xs')}>
            {note}
          </p>
        ) : null}
        {isCompactDesktop || pending ? null : (
          <p className="mt-2 flex items-center gap-1">
            <span className="text-sm text-muted-foreground">
              {displayValueStandard}
            </span>
          </p>
        )}
        <div
          className={cn(
            'mt-3 min-h-6',
            isCompactDesktop && 'mt-1.5 self-start min-h-[1.25rem] sm:mt-2.5 sm:min-h-[1.5rem]',
          )}
        >
          {/* A partial year against a whole one is no change (QA SEO-036), so it gets no badge; the slot keeps its height. */}
          {partial ? null : (
            <TrendBadge
              trend={trend}
              trendLabel={trendLabel}
              metricKind={metricKind}
              className={isCompactDesktop ? 'text-[9px] px-1 py-0 sm:text-xs sm:px-2 sm:py-0.5' : undefined}
            />
          )}
        </div>
      </CardContent>
    </Card>
  );
};

interface EntityFinancialSummaryProps {
  totalIncome: number | null | undefined;
  totalExpenses: number | null | undefined;
  budgetBalance: number | null | undefined;
  periodLabel: string;
  isLoading?: boolean;
  readonly isRefreshing?: boolean;
  normalizationOptions: NormalizationOptions;
  /** The API's CPI base year, for real values' unit (`EntityDetailsData.cpiBaseYear`). */
  readonly realBaseYear?: number | null;
  trends?: {
    readonly income?: EntityFinancialSummaryTrend;
    readonly expenses?: EntityFinancialSummaryTrend;
    readonly balance?: EntityFinancialSummaryTrend;
  };
  trendLabel?: string;
  density?: EntityFinancialSummaryDensity;
  /** The period is a year not yet over (`isPartialYear`): its label says so, and no card compares it with the year before. */
  readonly partial?: boolean;
  /** One quiet line per card (transfers left out): given, every card reserves the line. */
  readonly notes?: { readonly income?: React.ReactNode; readonly expenses?: React.ReactNode; readonly balance?: React.ReactNode };
  readonly pending?: { readonly expenses?: boolean };
}

export const EntityFinancialSummary: React.FC<EntityFinancialSummaryProps> = (
  { totalIncome, totalExpenses, budgetBalance, periodLabel, isLoading, isRefreshing, normalizationOptions, realBaseYear, trends, trendLabel, density = 'default', partial = false, notes, pending }
) => {
  if (isLoading) {
    return <EntityFinancialSummarySkeleton density={density} />;
  }

  const normalized = normalizeNormalizationOptions(normalizationOptions)
  const format: 'currency' | 'percent' = normalized.normalization === 'percent_gdp' ? 'percent' : 'currency'
  const unit = getNormalizationUnit({
    normalization: normalized.normalization,
    currency: normalized.currency,
    inflation_adjusted: normalized.inflation_adjusted,
    real_base_year: realBaseYear,
  })

  return (
    <section className={getEntityFinancialSummaryClassNames(density).section} aria-busy={isRefreshing || undefined}>
      <EntityFinancialSummaryCard title={t`Total Income`} value={totalIncome} icon={TrendingUp} color="green" periodLabel={periodLabel} currency={normalized.currency} format={format} unit={unit} trend={trends?.income} trendLabel={trendLabel} density={density} metricKind="income" isRefreshing={isRefreshing} partial={partial} showNote={notes !== undefined} note={notes?.income} />
      <EntityFinancialSummaryCard title={t`Total Expenses`} value={totalExpenses} icon={TrendingDown} color="red" periodLabel={periodLabel} currency={normalized.currency} format={format} unit={unit} trend={trends?.expenses} trendLabel={trendLabel} density={density} metricKind="expenses" isRefreshing={isRefreshing} partial={partial} showNote={notes !== undefined} note={notes?.expenses} pending={pending?.expenses} />
      <EntityFinancialSummaryCard title={t`Income - Expenses`} value={budgetBalance} icon={Scale} color="blue" periodLabel={periodLabel} currency={normalized.currency} format={format} unit={unit} trend={trends?.balance} trendLabel={trendLabel} density={density} metricKind="balance" isRefreshing={isRefreshing} partial={partial} showNote={notes !== undefined} note={notes?.balance} />
    </section>
  );
}; 
