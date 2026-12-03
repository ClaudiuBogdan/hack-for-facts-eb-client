import React, { useCallback, useEffect, useMemo, useRef } from 'react'
import { t } from '@lingui/core/macro'
import { Bar, CartesianGrid, Cell, ComposedChart, LabelList, Legend, Line, ReferenceLine, Tooltip, XAxis, YAxis } from 'recharts'
import { SafeResponsiveContainer } from '@/components/charts/safe-responsive-container'
import { yValueFormatter } from '@/components/charts/components/chart-renderer/utils'
import { formatNumber } from '@/lib/utils'
import { useMediaQuery } from '@/hooks/use-media-query'
import { ENTITY_FINANCIAL_TRENDS_CHART_HEIGHT } from './entity-financial-frames'
import { isPartialYear, partialPeriodLabel } from './partial-year'
import type { EntityFinancialTrendsProps } from './EntityFinancialTrends'

/**
 * Given the merged chart data and the currently-selected year, return the Set
 * of data-point indices that should display a bar / line label.
 *
 * Rules:
 *  - ≤ 5 points  → label every point
 *  - ≤ 10 points → first, last, current year
 *  - > 10 points → current year only
 */
function selectLabelIndices(
  data: readonly { label: string }[],
  currentYear: number,
): Set<number> {
  const count = data.length
  if (count === 0) return new Set()

  if (count <= 5) {
    return new Set(data.map((_, i) => i))
  }

  const indices = new Set<number>()

  if (count <= 10) {
    indices.add(0)
    indices.add(count - 1)
  }

  const currentYearStr = String(currentYear)
  for (let i = 0; i < count; i++) {
    if (data[i].label.startsWith(currentYearStr)) {
      indices.add(i)
      break
    }
  }

  return indices
}

function MultiLineYAxisTick(props: {
  x?: number
  y?: number
  payload?: { value: number }
  unit: string
  mirror?: boolean
}) {
  const { x = 0, y = 0, payload, unit, mirror } = props
  return (
    <text
      x={mirror ? x + 4 : x}
      y={y}
      textAnchor={mirror ? 'start' : 'end'}
      fontSize={mirror ? 10 : 12}
      fill="currentColor"
      opacity={mirror ? 0.7 : 1}
    >
      <tspan x={mirror ? x + 4 : x} dy={-6}>{formatNumber(payload?.value, 'compact')}</tspan>
      <tspan x={mirror ? x + 4 : x} dy={mirror ? 12 : 14} fontSize={mirror ? 8 : 10} opacity={0.6}>{unit}</tspan>
    </text>
  )
}

/** A partial year's bars: the outline dashed, the fill as the other years'. */
const PARTIAL_DASH = '5 3'

/** „2026 (parțial)” for a partial year, the label itself otherwise. */
function periodWords(label: string, partial: ReadonlySet<string>): string {
  return partial.has(label) ? partialPeriodLabel(label) : label
}

/**
 * The x-axis tick: the period, and „(parțial)” on a line under a partial year, so the tick stays a year wide.
 * The class is the default tick's: recharts reads the tick's font size from it to decide which ticks fit.
 */
function PeriodTick(props: { x?: number; y?: number; payload?: { value: string | number }; partial: ReadonlySet<string>; fontSize: number }) {
  const { x = 0, y = 0, payload, partial, fontSize } = props
  const label = String(payload?.value ?? '')
  const words = periodWords(label, partial)
  // Both languages say it as „{label} (…)”: the label on the first line, the rest under it.
  const rest = words !== label && words.startsWith(label) ? words.slice(label.length).trim() : null
  return (
    <text x={x} y={y} textAnchor="middle" fontSize={fontSize} fill="#666" className="recharts-cartesian-axis-tick-value">
      <tspan x={x} dy="0.71em">{rest == null ? words : label}</tspan>
      {rest ? <tspan x={x} dy="1.2em">{rest}</tspan> : null}
    </text>
  )
}

type PlotProps = Pick<EntityFinancialTrendsProps,
  'incomeTrend' | 'expenseTrend' | 'balanceTrend' | 'currentYear' | 'onYearChange' |
  'periodType' | 'onSelectPeriod' | 'selectedQuarter' | 'selectedMonth' | 'onPrefetchPeriod' |
  'onCancelPrefetchPeriod' | 'latestCompleteYear'
> & { readonly titleId: string; readonly unit: string }

export function EntityFinancialTrendsPlot({
  incomeTrend, expenseTrend, balanceTrend, currentYear, onYearChange, periodType = 'YEAR',
  onSelectPeriod, selectedQuarter, selectedMonth, onPrefetchPeriod, onCancelPrefetchPeriod,
  latestCompleteYear, titleId, unit,
}: PlotProps) {
  const isMobile = useMediaQuery('(max-width: 768px)')
  const mergedData = useMemo(() => {
    const indexed = [incomeTrend, expenseTrend, balanceTrend].map(series => {
      const points = new Map<string, number | null>();
      for (const point of series?.data ?? []) {
        const label = String(point.x);
        if (!points.has(label)) points.set(label, point.y);
      }
      return { points, missing: new Set(series?.missingPeriods ?? []) };
    });
    const labels = [...new Set(indexed.flatMap(series => [
      ...series.points.keys(), ...series.missing,
    ]))].sort();
    const getValue = (index: number, label: string): number | null => {
      const series = indexed[index];
      return series?.missing.has(label) ? null : series?.points.get(label) ?? null;
    };
    return labels.map(label => ({
      label,
      income: getValue(0, label),
      expense: getValue(1, label),
      balance: getValue(2, label),
    }));
  }, [incomeTrend, expenseTrend, balanceTrend]);

  // Which points are a year not yet over: their bars get a dashed outline, their tick a second line and their
  // tooltip the same words. Decided once per render, so the bars, the ticks and the tooltip always agree.
  const now = new Date()
  const partialPoints = mergedData.map(point => isPartialYear(point.label, periodType, now, latestCompleteYear))
  const partialLabels: ReadonlySet<string> = new Set(mergedData.filter((_, index) => partialPoints[index]).map(point => point.label))
  const hasPartialYear = partialLabels.size > 0

  const yAxisWidth = useMemo(() => {
    if (!mergedData.length) return 40
    const allValues = mergedData.flatMap((d) => [d.income, d.expense, d.balance])
    const maxAbsValue = allValues.reduce<number>((max, value) => value === null ? max : Math.max(max, Math.abs(value)), 0)
    const longestLabel = formatNumber(maxAbsValue, 'compact')
    // ~7px per character of the value at fontSize 12, ~6px of the unit under it at fontSize 10, plus 6px padding
    return Math.max(longestLabel.length * 7, unit.length * 6) + 6
  }, [mergedData, unit])

  const CustomTooltip = ({ active, payload, label }: { active?: boolean; payload?: { name: string; value: number; color: string; stroke?: string; dataKey: string; }[]; label?: string }) => {
    if (active && payload?.length) {
      const monthNames: Record<string, string> = {
        '01': t`January`, '02': t`February`, '03': t`March`, '04': t`April`, '05': t`May`, '06': t`June`,
        '07': t`July`, '08': t`August`, '09': t`September`, '10': t`October`, '11': t`November`, '12': t`December`,
      }
      const heading = periodType === 'YEAR' ? t`Year` : periodType === 'QUARTER' ? t`Quarter` : t`Month`
      const prettyLabel = periodType === 'MONTH' ? (monthNames[label ?? ''] ?? String(label)) : periodWords(String(label), partialLabels)
      return (
        <div className="bg-white/80 dark:bg-slate-800/90 backdrop-blur-sm p-3 border border-slate-300 dark:border-slate-700 rounded-lg shadow-lg">
          <p className="label font-bold mb-2">{heading}: {prettyLabel}</p>
          <div className="flex flex-col gap-2">
            {payload.map((pld) => (
              <div key={pld.dataKey} style={{ color: pld.stroke || pld.color }} className="flex flex-row gap-4 justify-between items-center text-sm">
                <p>{pld.name}</p>
                <p className="font-mono text-md font-bold text-slate-800 dark:text-slate-400">{yValueFormatter(pld.value, unit)}</p>
              </div>
            ))}
          </div>
        </div>
      );
    }
    return null;
  };

  const handleChartClick = (e: { activeLabel?: string | number }) => {
    if (!e || !e.activeLabel) return;
    const raw = String(e.activeLabel);
    if (periodType === 'YEAR') {
      const match = raw.match(/^(\d{4})/);
      const year = match ? Number(match[1]) : Number(raw);
      if (onYearChange && Number.isFinite(year)) onYearChange(year);
      return;
    }
    if (periodType === 'MONTH') {
      const m = raw.match(/^\d{4}-(0[1-9]|1[0-2])$/) || raw.match(/^(0[1-9]|1[0-2])$/);
      if (m) onSelectPeriod?.(m[1]);
      return;
    }
    if (periodType === 'QUARTER') {
      const m = raw.match(/^\d{4}-(Q[1-4])$/) || raw.match(/^(Q[1-4])$/);
      if (m) onSelectPeriod?.(m[1]);
      return;
    }
  };

  const lastPrefetchLabelRef = React.useRef<{ label: string; callback: typeof onPrefetchPeriod } | null>(null);
  const handleChartLeave = () => {
    lastPrefetchLabelRef.current = null;
    onCancelPrefetchPeriod?.();
  };
  const handleChartHover = (e: { activeLabel?: string | number }) => {
    if (!onPrefetchPeriod) return;
    if (!e?.activeLabel) {
      handleChartLeave();
      return;
    }
    const raw = String(e.activeLabel);
    let label = raw;
    if (periodType === 'MONTH') {
      const m = raw.match(/^\d{4}-(0[1-9]|1[0-2])$/) || raw.match(/^(0[1-9]|1[0-2])$/);
      if (m) label = m[1];
    } else if (periodType === 'QUARTER') {
      const m = raw.match(/^\d{4}-(Q[1-4])$/) || raw.match(/^(Q[1-4])$/);
      if (m) label = m[1];
    } else if (periodType === 'YEAR') {
      const match = raw.match(/^(\d{4})/);
      if (match) label = match[1];
    }
    if (label === lastPrefetchLabelRef.current?.label && onPrefetchPeriod === lastPrefetchLabelRef.current.callback) return;
    lastPrefetchLabelRef.current = { label, callback: onPrefetchPeriod };
    onPrefetchPeriod(label);
  };

  // Avoid restarting animations when data hasn't changed
  const dataSignature = useMemo(() => {
    const parts = (mergedData || []).map(d => `${d.label}|${d.income}|${d.expense}|${d.balance}`)
    return parts.join(';')
  }, [mergedData])
  const prevSignatureRef = useRef<string | null>(null)
  const shouldAnimate = prevSignatureRef.current !== dataSignature
  useEffect(() => {
    prevSignatureRef.current = dataSignature
  }, [dataSignature])

  const labelIndices = useMemo(
    () => selectLabelIndices(mergedData, currentYear),
    [mergedData, currentYear],
  )

  const makeSelectiveLabelContent = useCallback(
    (
      baseAngle: number,
      baseOffset: number,
      everyBar: boolean,
    ) => {
      return function SelectiveLabel(props: { x?: number | string; y?: number | string; index?: number; value?: number | string; [key: string]: unknown }) {
        const x = Number(props.x ?? 0)
        const y = Number(props.y ?? 0)
        const index = Number(props.index ?? 0)
        const value = props.value
        if (value === null || value === undefined) return null

        if (!everyBar && !labelIndices.has(index)) return null

        // The amount only: the axis under it carries the unit, which with real values is too long for a bar's label.
        const text = formatNumber(Number(value), 'compact')
        const transform = baseAngle
          ? `rotate(${baseAngle}, ${x}, ${y - baseOffset})`
          : undefined

        return (
          <text
            x={x}
            y={y - baseOffset}
            textAnchor="middle"
            fontSize={11}
            fill="currentColor"
            className="text-foreground"
            transform={transform}
          >
            {text}
          </text>
        )
      }
    },
    [labelIndices],
  )

  return (
    <SafeResponsiveContainer width="100%" height={ENTITY_FINANCIAL_TRENDS_CHART_HEIGHT}>
      <ComposedChart
        aria-labelledby={titleId}
        data={mergedData}
        margin={isMobile
          ? { top: 30, right: 8, left: 0, bottom: 5 }
          : { top: 30, right: 40, left: 4, bottom: 5 }
        }
        onClick={handleChartClick}
        onMouseMove={handleChartHover}
        onMouseLeave={handleChartLeave}
        className="cursor-pointer"
      >
        <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
        <XAxis
          dataKey="label"
          tick={<PeriodTick partial={partialLabels} fontSize={isMobile ? 10 : 12} />}
          height={hasPartialYear ? 44 : 30}
          tickLine={false}
          axisLine={false}
        />
        <YAxis
          tick={<MultiLineYAxisTick unit={unit} mirror={isMobile} />}
          tickLine={false}
          axisLine={false}
          mirror={isMobile}
          width={isMobile ? 0 : yAxisWidth}
        />
        <Tooltip content={<CustomTooltip />} isAnimationActive={false} />
        <Legend wrapperStyle={{ fontSize: '14px' }} />
        <ReferenceLine y={0} stroke="#64748b" strokeWidth={1} strokeDasharray="2 4" />

        {periodType === 'YEAR' && (
          <ReferenceLine x={String(currentYear)} stroke="gray" strokeDasharray="6 3" strokeWidth={1} />
        )}
        {periodType === 'QUARTER' && selectedQuarter && (
          <ReferenceLine x={`${currentYear}-${selectedQuarter}`} stroke="gray" strokeDasharray="6 3" strokeWidth={1} />
        )}
        {periodType === 'MONTH' && selectedMonth && (
          <ReferenceLine x={`${currentYear}-${selectedMonth}`} stroke="gray" strokeDasharray="6 3" strokeWidth={1} />
        )}

        <Bar
          dataKey="income"
          name={t`Income`}
          fill="#10b981"
          fillOpacity={0.2}
          stroke="#0f766e"
          strokeWidth={2}
          radius={[3, 3, 0, 0]}
          isAnimationActive={shouldAnimate}
          animationEasing='ease-in-out'
          animationBegin={shouldAnimate ? 300 : 0}
        >
          {mergedData.map((point, index) => <Cell key={point.label} strokeDasharray={partialPoints[index] ? PARTIAL_DASH : undefined} />)}
          {!isMobile && <LabelList dataKey="income" content={makeSelectiveLabelContent(periodType === 'QUARTER' ? 0 : -45, 24, false) as unknown as React.ReactElement} />}
        </Bar>
        <Bar
          dataKey="expense"
          name={t`Expenses`}
          fill="#f43f5e"
          fillOpacity={0.2}
          stroke="#be123c"
          strokeWidth={2}
          radius={[3, 3, 0, 0]}
          isAnimationActive={shouldAnimate}
          animationEasing='ease-in-out'
          animationBegin={shouldAnimate ? 300 : 0}
        >
          {mergedData.map((point, index) => <Cell key={point.label} strokeDasharray={partialPoints[index] ? PARTIAL_DASH : undefined} />)}
          {!isMobile && <LabelList dataKey="expense" content={makeSelectiveLabelContent(periodType === 'QUARTER' ? 0 : -45, 24, true) as unknown as React.ReactElement} />}
        </Bar>

        <Line
          type="monotone"
          dataKey="balance"
          connectNulls={false}
          name={t`Balance`}
          stroke="#6366f1"
          isAnimationActive={shouldAnimate}
          animationBegin={shouldAnimate ? 900 : 0}
          strokeWidth={2.5}
          dot={{ r: 4, fill: '#6366f1', strokeWidth: 2, stroke: '#f8fafc' }}
          activeDot={{ r: 6 }}
        >
          {!isMobile && <LabelList dataKey="balance" content={makeSelectiveLabelContent(0, 12, false) as unknown as React.ReactElement} />}
        </Line>
      </ComposedChart>
    </SafeResponsiveContainer>
  )
}
