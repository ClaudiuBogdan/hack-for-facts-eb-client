import {
  XAxis, YAxis, CartesianGrid, Tooltip, Legend, ReferenceLine,
} from 'recharts';
import type { LegendPayload } from 'recharts';
import { Chart } from '@/schemas/charts';
import { CustomSeriesTooltip } from './Tooltips';
import { ReactNode, useCallback, useMemo, memo } from 'react';
import { ChartAnnotation } from './ChartAnnotation';
import { AnnotationPositionChange } from './interfaces';
import { yTickFormatter } from '../utils';
import { UnitMap } from '@/components/charts/hooks/useChartData';
import { useIsMobile } from '@/hooks/use-mobile';
import { useChartStyle } from '../chart-style';

function YAxisUnitLabel({ viewBox, value }: { viewBox?: { x: number; y: number; width: number; height: number }; value?: string }) {
  if (!viewBox || !value) return null;
  const fontSize = 12;
  const paddingX = 6;
  const paddingY = 10;
  const cx = viewBox.x + viewBox.width / 2 - paddingX;
  const cy = viewBox.y + viewBox.height - paddingY;

  return (
    <g transform={`rotate(-90, ${cx}, ${cy})`}>
      <text
        x={cx} y={cy}
        fontSize={fontSize} fontWeight={500}
        textAnchor="middle" dominantBaseline="central"
        fill="var(--color-muted-foreground, #64748b)"
      >
        {value}
      </text>
    </g>
  );
}

/**
 * Refined style: the axis's unit written once, level, above its top tick, on the side the ticks are on
 * (the classic label is turned up the axis and can run into the lowest tick).
 */
function YAxisUnitCaption({ viewBox, value, side }: { viewBox?: { x: number; y: number; width: number; height: number }; value?: string; side: 'left' | 'right' | 'inside' }) {
  if (!viewBox || !value) return null;
  const x = side === 'left' ? viewBox.x + viewBox.width - 4 : side === 'right' ? viewBox.x + 4 : viewBox.x + 2;
  return (
    <text
      x={x} y={viewBox.y - 14}
      fontSize={11} fontWeight={500}
      textAnchor={side === 'left' ? 'end' : 'start'}
      fill="#737373"
      className="fill-muted-foreground select-none"
    >
      {value}
    </text>
  );
}

/** Refined style: the series' names in a left-aligned row under the plot, each with the mark it is drawn with. */
function RefinedLegend({ payload, mark, formatter }: { payload?: readonly LegendPayload[]; mark: 'line' | 'block'; formatter: (value: string | number) => string }) {
  if (!payload?.length) return null;
  return (
    <ul className="flex flex-wrap items-center gap-x-4 gap-y-1 pl-1 pt-3 text-xs text-muted-foreground">
      {payload.map((entry, index) => (
        <li key={`${String(entry.value)}-${index}`} className="flex items-center gap-1.5 whitespace-nowrap" title={String(entry.value ?? '')}>
          <span
            aria-hidden="true"
            className={mark === 'line' ? 'h-[3px] w-3 shrink-0 rounded-full' : 'size-2.5 shrink-0 rounded-[2px]'}
            style={{ backgroundColor: entry.color }}
          />
          <span>{formatter(entry.value ?? '')}</span>
        </li>
      ))}
    </ul>
  );
}

interface MultiAxisChartContainerProps {
  chart: Chart;
  unitMap: UnitMap;
  children: ((getYAxisId: (seriesId: string) => string) => ReactNode) | ReactNode;
  onAnnotationPositionChange: (pos: AnnotationPositionChange) => void;
  disableTooltip?: boolean;
  diffStateKey?: string;
}
function truncateLegendLabel(value: string | number, maxLength: number = 36) {
  const trimmedValue = String(value).trim()
  if (trimmedValue.length <= maxLength) {
    return trimmedValue
  }

  return `${trimmedValue.slice(0, maxLength - 1)}…`
}

// Custom comparison function that ignores the children function prop
// since it's recreated on every parent render but the chart structure stays the same
function arePropsEqual(
  prevProps: MultiAxisChartContainerProps,
  nextProps: MultiAxisChartContainerProps
): boolean {
  // Compare non-function props that actually affect rendering
  return (
    prevProps.chart === nextProps.chart &&
    prevProps.unitMap === nextProps.unitMap &&
    prevProps.disableTooltip === nextProps.disableTooltip &&
    prevProps.onAnnotationPositionChange === nextProps.onAnnotationPositionChange &&
    prevProps.diffStateKey === nextProps.diffStateKey
  );
}

export const MultiAxisChartContainer = memo(function MultiAxisChartContainer({ unitMap, chart, children, onAnnotationPositionChange, disableTooltip }: MultiAxisChartContainerProps) {
  const isMobile = useIsMobile();
  const style = useChartStyle();
  const refined = style === 'refined';

  // Group series by unit with stable, sorted order for consistent axis IDs/orientation
  const unitGroups = useMemo(() => {
    const groups = new Map<string, { unit: string; series: string[] }>();

    chart.series
      .filter(s => s.enabled)
      .forEach(series => {
        const unit = unitMap.get(series.id) || '';
        if (!groups.has(unit)) {
          groups.set(unit, { unit, series: [] });
        }
        groups.get(unit)!.series.push(series.id);
      });

    return Array.from(groups.values()).sort((a, b) => a.unit.localeCompare(b.unit));
  }, [chart.series, unitMap]);

  // Deterministic mapping unit -> axis index
  const unitToAxisIndex = useMemo(() => {
    const map = new Map<string, number>();
    unitGroups.forEach((g, idx) => map.set(g.unit, idx));
    return map;
  }, [unitGroups]);

  const getYAxisId = useCallback((seriesId: string) => {
    const group = unitGroups.find(g => g.series.includes(seriesId));
    if (!group) return 'yaxis-0';
    const axisIndex = unitToAxisIndex.get(group.unit) ?? 0;
    return `yaxis-${axisIndex}`;
  }, [unitGroups, unitToAxisIndex]);

  // Stable legend sorter; must be declared unconditionally to respect hooks rules
  const legendItemSorter = useCallback(() => 0, []);
  const maxLegendLabelLength = isMobile ? 20 : 36;
  const legendFormatter = useCallback(
    (value: string | number) => truncateLegendLabel(value, maxLegendLabelLength),
    [maxLegendLabelLength],
  )

  const enabledSeriesCount = chart.series.filter(s => s.enabled).length;
  const legendHeight = useMemo(() => {
    const itemsPerRow = isMobile ? 2 : 4;
    const rows = Math.max(1, Math.ceil(enabledSeriesCount / itemsPerRow));
    return 16 + rows * 20;
  }, [enabledSeriesCount, isMobile]);

  // Memoized props/objects to avoid prop identity changes causing re-renders/flicker
  const xAxisTickProps = useMemo(() => ({ fontSize: 12 }), []);
  const tooltipReverseDirection = useMemo(() => ({ y: true as const }), []);
  const tooltipWrapperStyle = useMemo(() => ({ zIndex: 10 }), []);
  const tooltipCursor = useMemo(() => ({ stroke: 'rgba(0, 0, 0, 0.1)', strokeWidth: 1 }), []);
  const legendWrapperStyle = useMemo(() => ({ zIndex: 1 }), []);
  const refinedTick = useMemo(() => ({ fontSize: 11 }), []);
  const refinedAxisLine = useMemo(() => ({ className: 'stroke-border' }), []);
  const refinedCursor = useMemo(() => ({ className: 'stroke-muted-foreground/40', strokeWidth: 1 }), []);
  const legendMark = chart.config.chartType === 'line' ? 'line' as const : 'block' as const;
  const refinedLegendContent = useCallback(
    (props: { payload?: readonly LegendPayload[] }) => <RefinedLegend payload={props.payload} mark={legendMark} formatter={legendFormatter} />,
    [legendMark, legendFormatter],
  );
  const tooltipContent = useMemo(() => (
    <CustomSeriesTooltip chartConfig={chart.config} chart={chart} />
  ), [chart]);

  if (style === 'thumbnail') {
    // The plot alone: the axes still place the data, but take no room and draw nothing.
    return (
      <>
        <XAxis dataKey="year" hide />
        {unitGroups.map((group) => {
          const axisIndex = unitToAxisIndex.get(group.unit) ?? 0;
          return <YAxis key={`yaxis-${group.unit || 'none'}`} yAxisId={`yaxis-${axisIndex}`} hide />;
        })}
        {typeof children === 'function' ? children(getYAxisId) : children}
      </>
    );
  }

  return (
    <>
      {chart.config.showGridLines && (refined
        ? <CartesianGrid vertical={false} className="stroke-border/70" />
        : <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />)}
      {refined ? (
        <XAxis
          dataKey="year"
          className="fill-muted-foreground select-none tabular-nums"
          tick={refinedTick}
          tickLine={false}
          axisLine={refinedAxisLine}
          tickMargin={8}
          allowDataOverflow={false}
        />
      ) : (
        <XAxis
          dataKey="year"
          className="text-xs fill-muted-foreground select-none"
          tick={xAxisTickProps}
          allowDataOverflow={false}
        />
      )}

      {/* Render Y-axes for each unit */}
      {unitGroups.map((group) => {
        const axisIndex = unitToAxisIndex.get(group.unit) ?? 0;
        const side = axisIndex % 2 === 0 ? 'left' : 'right';
        if (refined) {
          return (
            <YAxis
              key={`yaxis-${group.unit || 'none'}`}
              yAxisId={`yaxis-${axisIndex}`}
              orientation={side}
              className="fill-muted-foreground select-none tabular-nums"
              tick={refinedTick}
              tickLine={false}
              axisLine={false}
              tickMargin={6}
              tickFormatter={(value: number) => yTickFormatter(value, group.unit)}
              allowDataOverflow={false}
              mirror={isMobile}
              // Mirrored inside the plot on a phone: the width keeps a tick such as „4,5 mii” on one line, for the
              // first left and right axes only (further ones would stack across the plot).
              width={isMobile ? (axisIndex < 2 ? 80 : 0) : 'auto'}
              label={group.unit && !group.unit.includes('%')
                ? <YAxisUnitCaption value={group.unit} side={isMobile ? 'inside' : side} />
                : undefined}
            />
          );
        }
        return (
          <YAxis
            key={`yaxis-${group.unit || 'none'}`}
            yAxisId={`yaxis-${axisIndex}`}
            orientation={axisIndex % 2 === 0 ? 'left' : 'right'}
            className="text-xs fill-muted-foreground select-none"
            tickFormatter={(value: number) => yTickFormatter(value, group.unit)}
            allowDataOverflow={false}
            mirror={isMobile}
            // Mirrored into the plot on a phone. Recharts draws no ticks for an axis with no width, so the first left
            // and first right axis keep one their tick labels fit in on one line („4,5 mii”); further axes would stack
            // across the plot by that width, so they stay unlabelled.
            width={isMobile ? (axisIndex < 2 ? 80 : 0) : undefined}
            label={!isMobile && group.unit && !group.unit.includes('%')
              ? <YAxisUnitLabel value={group.unit} />
              : undefined}
          />
        );
      })}

      {/* Refined style: zero drawn as the one stronger line, where an axis crosses it. */}
      {refined && unitGroups.map((group) => {
        const axisIndex = unitToAxisIndex.get(group.unit) ?? 0;
        return (
          <ReferenceLine
            key={`zero-${group.unit || 'none'}`}
            y={0}
            yAxisId={`yaxis-${axisIndex}`}
            className="stroke-foreground/30"
            strokeWidth={1}
            ifOverflow="discard"
          />
        );
      })}

      {chart.config.showTooltip && !disableTooltip && !isMobile && (
        <Tooltip
          reverseDirection={tooltipReverseDirection}
          animationDuration={100}
          content={tooltipContent}
          wrapperStyle={tooltipWrapperStyle}
          cursor={refined ? refinedCursor : tooltipCursor}
          offset={refined ? 16 : undefined}
        />
      )}

      {chart.config.showLegend && refined && <Legend
        verticalAlign="bottom"
        align="left"
        wrapperStyle={legendWrapperStyle}
        itemSorter={legendItemSorter}
        content={refinedLegendContent}
      />}

      {chart.config.showLegend && !refined && <Legend
        verticalAlign="bottom"
        height={legendHeight}
        wrapperStyle={legendWrapperStyle}
        itemSorter={legendItemSorter}
        formatter={legendFormatter}
      />}

      {/* Pass the getYAxisId function to children */}
      {typeof children === 'function' ? children(getYAxisId) : children}

      {chart.config.showAnnotations && chart.annotations.filter(a => a.enabled).map((annotation) => (
        <ChartAnnotation
          key={annotation.id}
          annotation={annotation}
          globalEditable={chart.config.editAnnotations}
          onPositionChange={onAnnotationPositionChange}
        />
      ))}

    </>
  );
}, arePropsEqual);
