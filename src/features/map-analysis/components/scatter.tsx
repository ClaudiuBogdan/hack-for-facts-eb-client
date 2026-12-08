import { useId, useMemo, useRef } from 'react'
import { cn } from '@/lib/utils'
import type { ReportPairs } from '../model/report-model'
import { formatTick, formatValue, residualText } from '../stats/format'
import { axisPosition, type Axis } from '../stats/scale'
import { trendAt, type ResidualRank, type Trend } from '../stats/stats'
import { DotCanvas, type DotLayer } from './dot-canvas'
import { NARROW_WIDTH, axisCaption, type PlaceName } from './report-layout'
import { ChartTip, TipLines } from './report-parts'
import { useNearestDot } from './use-nearest-dot'

/**
 * The scatter of „Relații”: one dot per place, the „față de” series along the bottom, the report's series up the side.
 *
 * - Dots on a canvas sized to its container (measured width × device pixel ratio); the grid, the axes, the trend line,
 *   the names and the hover ring are SVG, under and over it.
 * - The dots are faint and add up, so density reads; the places farthest from the trend are ringed and the first few
 *   are named on the chart. The list under the chart names all ten, and is the keyboard's and a screen reader's path.
 * - The axes never show a tick below zero for values that have none, and the labels never overlap the ticks.
 */

const MARGIN = { top: 26, right: 16, bottom: 44, left: 56 }

interface Box {
  readonly x0: number
  readonly x1: number
  readonly y0: number
  readonly y1: number
}

const overlaps = (a: Box, b: Box) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1

export interface ScatterChartProps {
  readonly pairs: ReportPairs
  readonly xAxis: Axis
  readonly yAxis: Axis
  readonly trend: Trend | undefined
  /** The pairs farthest from the trend, the farthest first. */
  readonly far: readonly ResidualRank[]
  readonly xLabel: string
  readonly yLabel: string
  readonly xUnit: string | undefined
  readonly yUnit: string | undefined
  readonly nameOf: (key: string) => PlaceName
  readonly width: number
  /** How many of the far places are named on the chart. */
  readonly labelCount: number
  /** A place pointed at in the list under the chart. */
  readonly activeKey?: string
}

export function ScatterChart({ pairs, xAxis, yAxis, trend, far, xLabel, yLabel, xUnit, yUnit, nameOf, width, labelCount, activeKey }: Readonly<ScatterChartProps>) {
  const clipId = useId()
  const narrow = width < NARROW_WIDTH
  const height = narrow ? Math.round(Math.min(340, Math.max(260, width * 0.92))) : 420
  const plotWidth = Math.max(40, width - MARGIN.left - MARGIN.right)
  const plotHeight = height - MARGIN.top - MARGIN.bottom
  const n = pairs.keys.length

  const { xs, ys } = useMemo(() => {
    const px = new Float64Array(n)
    const py = new Float64Array(n)
    for (let index = 0; index < n; index += 1) {
      px[index] = axisPosition(xAxis, pairs.x[index]!) * plotWidth
      py[index] = (1 - axisPosition(yAxis, pairs.y[index]!)) * plotHeight
    }
    return { xs: px, ys: py }
  }, [n, pairs, plotHeight, plotWidth, xAxis, yAxis])

  const layers = useMemo<DotLayer[]>(
    () => [{ x: xs, y: ys, token: 'primary', alpha: n > 800 ? 0.32 : n > 150 ? 0.5 : 0.75, radius: n > 800 ? (narrow ? 1.9 : 2.3) : 3.2 }],
    [n, narrow, xs, ys],
  )
  const { hovered, handlers } = useNearestDot(xs, ys, 16)
  const activeIndex = activeKey === undefined ? -1 : pairs.keys.indexOf(activeKey)
  const marked = hovered >= 0 ? hovered : activeIndex

  // The far places' names: beside their dots, the farthest first, a name dropped when it would cover another.
  const labels = useMemo(() => {
    const placed: { index: number; x: number; y: number; anchor: 'start' | 'end'; text: string; box: Box }[] = []
    for (const rank of far.slice(0, labelCount)) {
      const x = MARGIN.left + xs[rank.index]!
      const y = MARGIN.top + ys[rank.index]!
      if (!Number.isFinite(x) || !Number.isFinite(y)) continue
      const text = nameOf(pairs.keys[rank.index]!).name
      const textWidth = text.length * 6.4 + 4
      const toLeft = x + 9 + textWidth > width - 4
      const box: Box = toLeft ? { x0: x - 9 - textWidth, x1: x - 5, y0: y - 8, y1: y + 6 } : { x0: x + 5, x1: x + 9 + textWidth, y0: y - 8, y1: y + 6 }
      if (box.x0 < 2 || placed.some((other) => overlaps(other.box, box))) continue
      placed.push({ index: rank.index, x: toLeft ? x - 9 : x + 9, y: y + 4, anchor: toLeft ? 'end' : 'start', text, box })
    }
    return placed
  }, [far, labelCount, nameOf, pairs.keys, width, xs, ys])

  const xOf = (value: number) => MARGIN.left + axisPosition(xAxis, value) * plotWidth
  const yOf = (value: number) => MARGIN.top + (1 - axisPosition(yAxis, value)) * plotHeight
  const baseline = MARGIN.top + plotHeight
  const ringShown = marked >= 0 && Number.isFinite(xs[marked]!) && Number.isFinite(ys[marked]!)
  const tipShown = hovered >= 0
  // Between points the tooltip keeps the last point's text, hidden: putting text into an empty one adds nodes.
  const lastTip = useRef(-1)
  if (tipShown) lastTip.current = hovered
  const tip = tipShown ? hovered : lastTip.current < n ? lastTip.current : -1
  const tipName = tip >= 0 ? nameOf(pairs.keys[tip]!) : undefined
  const xCaption = axisCaption(xUnit, xAxis)
  const yCaption = axisCaption(yUnit, yAxis)

  return (
    <div className="relative select-none" style={{ height }} data-chart="scatter">
      <svg width={width} height={height} className="absolute inset-0 block overflow-visible" aria-hidden="true">
        {yAxis.ticks.map((tick) => (
          <g key={`y-${tick}`}>
            <line x1={MARGIN.left} x2={MARGIN.left + plotWidth} y1={yOf(tick)} y2={yOf(tick)} className="stroke-foreground/[0.07]" />
            <text x={MARGIN.left - 8} y={yOf(tick) + 4} textAnchor="end" className="fill-muted-foreground text-[11px] tabular-nums">
              {formatTick(tick)}
            </text>
          </g>
        ))}
        {xAxis.ticks.map((tick, index) => {
          const x = xOf(tick)
          const last = index === xAxis.ticks.length - 1 && MARGIN.left + plotWidth - x < 20
          return (
            <g key={`x-${tick}`}>
              <line x1={x} x2={x} y1={MARGIN.top} y2={baseline} className="stroke-foreground/[0.07]" />
              <line x1={x} x2={x} y1={baseline} y2={baseline + 4} className="stroke-foreground/30" />
              <text x={x} y={baseline + 16} textAnchor={last ? 'end' : 'middle'} className="fill-muted-foreground text-[11px] tabular-nums">
                {formatTick(tick)}
              </text>
            </g>
          )
        })}
        <line x1={MARGIN.left} x2={MARGIN.left + plotWidth} y1={baseline} y2={baseline} className="stroke-foreground/30" />
        <line x1={MARGIN.left} x2={MARGIN.left} y1={MARGIN.top} y2={baseline} className="stroke-foreground/30" />
        {/* The axes' names: the side's above the plot, read left to right (never a turned text over the ticks). */}
        <text x={0} y={12} className="fill-foreground text-[11px] font-medium">
          {yLabel}
          {yCaption ? <tspan className="fill-muted-foreground font-normal">{` · ${yCaption}`}</tspan> : null}
        </text>
        <text x={MARGIN.left + plotWidth} y={baseline + 36} textAnchor="end" className="fill-foreground text-[11px] font-medium">
          {xLabel}
          {xCaption ? <tspan className="fill-muted-foreground font-normal">{` · ${xCaption}`}</tspan> : null}
        </text>
      </svg>

      <DotCanvas left={MARGIN.left} top={MARGIN.top} width={plotWidth} height={plotHeight} layers={layers} />

      <svg width={width} height={height} className="absolute inset-0 block overflow-visible" aria-hidden="true">
        <defs>
          <clipPath id={clipId}>
            <rect x={MARGIN.left} y={MARGIN.top} width={plotWidth} height={plotHeight} />
          </clipPath>
        </defs>
        {trend ? (
          <g clipPath={`url(#${clipId})`}>
            <line x1={xOf(xAxis.min)} y1={yOf(trendAt(trend, xAxis.min))} x2={xOf(xAxis.max)} y2={yOf(trendAt(trend, xAxis.max))} className="stroke-background" strokeWidth={4} />
            <line x1={xOf(xAxis.min)} y1={yOf(trendAt(trend, xAxis.min))} x2={xOf(xAxis.max)} y2={yOf(trendAt(trend, xAxis.max))} className="stroke-foreground" strokeWidth={1.5} />
          </g>
        ) : null}
        {far.map((rank) => {
          const x = MARGIN.left + xs[rank.index]!
          const y = MARGIN.top + ys[rank.index]!
          if (!Number.isFinite(x) || !Number.isFinite(y)) return null
          return <circle key={rank.index} cx={x} cy={y} r={4} className="fill-primary stroke-background" strokeWidth={1.5} />
        })}
        {labels.map((label) => (
          <text
            key={label.index}
            x={label.x}
            y={label.y}
            textAnchor={label.anchor}
            paintOrder="stroke"
            strokeWidth={3}
            strokeLinejoin="round"
            className="fill-foreground stroke-background text-[11px] font-medium"
          >
            {label.text}
          </text>
        ))}
        {/* Always there, hidden when no point is marked: the hover moves it, never adds or removes it. */}
        <circle
          cx={ringShown ? MARGIN.left + xs[marked]! : 0}
          cy={ringShown ? MARGIN.top + ys[marked]! : 0}
          r={6}
          className={cn('fill-primary stroke-foreground', !ringShown && 'invisible')}
          strokeWidth={1.5}
        />
      </svg>

      <div className="absolute touch-pan-y" style={{ left: MARGIN.left, top: MARGIN.top, width: plotWidth, height: plotHeight }} {...handlers} />

      {/* Mounted with the chart, hidden between points: the hover changes its text and place only. */}
      <ChartTip x={tip >= 0 ? MARGIN.left + xs[tip]! : 0} y={tip >= 0 ? MARGIN.top + ys[tip]! : 0} boxWidth={width} hidden={!tipShown}>
        <TipLines
          value={tip >= 0 ? formatValue(pairs.y[tip]!, yUnit) : ''}
          name={!tipName ? '' : tipName.context ? `${tipName.name}, ${tipName.context}` : tipName.name}
          lines={[
            tip >= 0 ? `${xLabel}: ${formatValue(pairs.x[tip]!, xUnit)}` : undefined,
            tip >= 0 && trend && Number.isFinite(trend.residuals[tip]!) ? residualText(trend.residuals[tip]!, trend.yScale, yUnit) : undefined,
          ]}
        />
      </ChartTip>
    </div>
  )
}
