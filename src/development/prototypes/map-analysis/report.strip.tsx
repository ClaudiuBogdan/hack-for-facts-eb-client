import { useMemo } from 'react'
import { t } from '@lingui/core/macro'
import { DotCanvas, useNearestDot, type DotLayer } from './report.dots'
import { formatFactor, formatTick, formatValue } from './report.format'
import type { ReportVector } from './report.model'
import { BottomAxis, ChartTip, PLOT_LEFT, PLOT_RIGHT, TipLines } from './report.parts'
import { axisPosition, hashUnit, type Axis } from './report.scale'
import type { Summary, Unusual } from './report.stats'

/**
 * The strip plot of „Valori neobișnuite”: one dot per UAT on the histogram's own axis, the unusual ones in navy, with
 * the rule's two fences drawn. Dots on a canvas (thousands of them), everything else SVG above it.
 *
 * - `dots` (the design's): every UAT is a dot, jittered up and down by a number made from its code, so a dot never
 *   moves between renders or devices.
 * - `box` (`&alt=1`): the usual values are a box (the quartiles, the median) with whiskers to the last usual value;
 *   only the unusual ones are dots. The rule's own picture, and quieter where thousands of dots pile up.
 */

export interface PlaceName {
  readonly name: string
  /** A UAT's county; empty for a group. */
  readonly context: string
}

export type StripVariant = 'dots' | 'box'

const LABEL_LANE = 20
const AXIS_BAND = 22
/** An 11 px label's width per character, near enough to place it. */
const CHAR_WIDTH = 6.1

function halo(text: string, x: number, y: number, anchor: 'start' | 'end' | 'middle', className: string) {
  return (
    <text x={x} y={y} textAnchor={anchor} paintOrder="stroke" strokeWidth={3} strokeLinejoin="round" className={`stroke-background ${className}`}>
      {text}
    </text>
  )
}

export interface StripChartProps {
  readonly vector: ReportVector
  readonly axis: Axis
  readonly summary: Summary
  readonly unusual: Unusual
  readonly unit: string | undefined
  readonly nameOf: (key: string) => PlaceName
  readonly width: number
  readonly variant: StripVariant
  /** A place pointed at in the list beside the chart. */
  readonly activeKey?: string
}

export function StripChart({ vector, axis, summary, unusual, unit, nameOf, width, variant, activeKey }: Readonly<StripChartProps>) {
  const narrow = width < 520
  const laneHeight = narrow ? 60 : 76
  const plotWidth = Math.max(40, width - PLOT_LEFT - PLOT_RIGHT)
  const laneTop = LABEL_LANE
  const baseline = laneTop + laneHeight
  const height = baseline + AXIS_BAND
  const n = vector.values.length

  // Positions inside the canvas (the plot's box): x along the axis, y jittered within the lane.
  const { xs, ys } = useMemo(() => {
    const px = new Float64Array(n)
    const py = new Float64Array(n)
    for (let index = 0; index < n; index += 1) {
      px[index] = axisPosition(axis, vector.values[index]!) * plotWidth
      py[index] = 5 + hashUnit(vector.keys[index]!) * (laneHeight - 10)
    }
    return { xs: px, ys: py }
  }, [axis, laneHeight, n, plotWidth, vector])

  const isUnusual = (index: number) => index < unusual.lowEnd || index >= unusual.highStart
  const layers = useMemo<DotLayer[]>(() => {
    const usual: number[] = []
    const far: number[] = []
    for (let index = 0; index < n; index += 1) (index < unusual.lowEnd || index >= unusual.highStart ? far : usual).push(index)
    const farLayer: DotLayer = { x: xs, y: ys, order: far, token: 'primary', alpha: 0.8, radius: narrow ? 2.4 : 2.8 }
    if (variant === 'box') return [farLayer]
    return [{ x: xs, y: ys, order: usual, token: 'muted-foreground', alpha: n > 800 ? 0.3 : 0.55, radius: narrow ? 1.6 : 1.9 }, farLayer]
  }, [n, narrow, unusual.highStart, unusual.lowEnd, variant, xs, ys])

  // In the box variant only the unusual dots are drawn, so only they answer the pointer.
  const hitX = useMemo(() => (variant === 'box' ? Float64Array.from(xs, (x, index) => (index < unusual.lowEnd || index >= unusual.highStart ? x : Number.NaN)) : xs), [unusual.highStart, unusual.lowEnd, variant, xs])
  const { hovered, handlers } = useNearestDot(hitX, ys, 14)
  const activeIndex = activeKey === undefined ? -1 : vector.keys.indexOf(activeKey)
  const marked = hovered >= 0 ? hovered : activeIndex

  const xOf = (value: number) => PLOT_LEFT + axisPosition(axis, value) * plotWidth
  const clampX = (x: number) => Math.min(PLOT_LEFT + plotWidth, Math.max(PLOT_LEFT, x))
  const lowerX = unusual.lower === undefined ? Number.NaN : xOf(unusual.lower)
  const upperX = unusual.upper === undefined ? Number.NaN : xOf(unusual.upper)
  const usualFrom = Number.isFinite(lowerX) ? clampX(lowerX) : PLOT_LEFT
  const usualTo = Number.isFinite(upperX) ? clampX(upperX) : PLOT_LEFT + plotWidth
  const fenceVisible = (x: number) => Number.isFinite(x) && x >= PLOT_LEFT && x <= PLOT_LEFT + plotWidth

  // The fences' words sit above the lane, turned away from the usual zone; near an edge they turn inwards, and when
  // the two would run into each other (a linear scale puts both fences at the left) they are said as one.
  const fences = [
    { key: 'lower', x: lowerX, text: unusual.lower === undefined ? '' : t`sub ${formatTick(unusual.lower)}`, outward: -1 },
    { key: 'upper', x: upperX, text: unusual.upper === undefined ? '' : t`peste ${formatTick(unusual.upper)}`, outward: 1 },
  ].filter((fence) => fenceVisible(fence.x) && fence.text !== '')
  const fenceLabels = (() => {
    const placed = fences.map((fence) => {
      const textWidth = fence.text.length * CHAR_WIDTH
      const fitsOutward = fence.outward < 0 ? fence.x - 5 - textWidth >= 0 : fence.x + 5 + textWidth <= width
      const direction = fitsOutward ? fence.outward : -fence.outward
      const from = direction < 0 ? fence.x - 5 - textWidth : fence.x + 5
      return { text: fence.text, x: fence.x + direction * 5, anchor: direction < 0 ? ('end' as const) : ('start' as const), from, to: from + textWidth }
    })
    const [first, second] = placed
    if (!first || !second || first.to + 8 <= second.from || second.to + 8 <= first.from) return placed
    const text = `${first.text} · ${second.text}`
    const start = Math.min(first.from, second.from)
    const fits = start + text.length * CHAR_WIDTH <= width
    return [{ text, x: fits ? Math.max(0, start) : width, anchor: fits ? ('start' as const) : ('end' as const), from: 0, to: 0 }]
  })()

  // The two extremes are named on the chart where a name fits clear of the crowd: the lowest between its dot and the
  // lower fence (or to its left), the highest between the upper fence and its dot. The list under the chart names all.
  const extremes = narrow
    ? []
    : [
        { index: unusual.lowCount > 0 ? 0 : -1, low: true },
        { index: unusual.highCount > 0 ? n - 1 : -1, low: false },
      ].flatMap(({ index, low }) => {
        if (index < 0 || !Number.isFinite(xs[index]!)) return []
        const x = PLOT_LEFT + xs[index]!
        const y = laneTop + ys[index]!
        const text = nameOf(vector.keys[index]!).name
        const textWidth = text.length * CHAR_WIDTH + 8
        const fitsRight = low ? x + textWidth < usualFrom - 2 : x + textWidth < width
        const fitsLeft = low ? x - textWidth > 0 : x - textWidth > usualTo + 2
        // Away from the usual zone first: the lowest reads to its left, the highest to its right.
        const anchor = low ? (fitsLeft ? 'end' : fitsRight ? 'start' : undefined) : fitsLeft ? 'end' : fitsRight ? 'start' : undefined
        return anchor ? [{ index, x, y, text, anchor: anchor as 'start' | 'end' }] : []
      })
  const markedName = marked >= 0 ? nameOf(vector.keys[marked]!) : undefined
  const markedValue = marked >= 0 ? vector.values[marked]! : 0

  // The box variant's whiskers end at the last usual values.
  const whiskerLow = unusual.lowEnd < n ? vector.values[unusual.lowEnd]! : summary.min
  const whiskerHigh = unusual.highStart > 0 ? vector.values[unusual.highStart - 1]! : summary.max
  const middle = laneTop + laneHeight / 2

  return (
    <div className="relative select-none" style={{ height }}>
      <svg width={width} height={height} className="absolute inset-0 block overflow-visible" aria-hidden="true">
        {/* Where the rule calls a value usual: between its fences. */}
        <rect x={usualFrom} y={laneTop} width={Math.max(0, usualTo - usualFrom)} height={laneHeight} className="fill-foreground/[0.04]" />
        {variant === 'box' && summary.q3 > summary.q1 ? (
          <g>
            <line x1={xOf(whiskerLow)} x2={xOf(summary.q1)} y1={middle} y2={middle} className="stroke-foreground/50" />
            <line x1={xOf(summary.q3)} x2={xOf(whiskerHigh)} y1={middle} y2={middle} className="stroke-foreground/50" />
            <line x1={xOf(whiskerLow)} x2={xOf(whiskerLow)} y1={middle - 7} y2={middle + 7} className="stroke-foreground/50" />
            <line x1={xOf(whiskerHigh)} x2={xOf(whiskerHigh)} y1={middle - 7} y2={middle + 7} className="stroke-foreground/50" />
            <rect x={xOf(summary.q1)} y={middle - 13} width={xOf(summary.q3) - xOf(summary.q1)} height={26} className="fill-background stroke-foreground/60" />
            <rect x={xOf(summary.q1)} y={middle - 13} width={xOf(summary.q3) - xOf(summary.q1)} height={26} className="fill-primary/15" />
            <line x1={xOf(summary.median)} x2={xOf(summary.median)} y1={middle - 13} y2={middle + 13} className="stroke-foreground" strokeWidth={2} />
          </g>
        ) : null}
        <BottomAxis axis={axis} left={PLOT_LEFT} width={plotWidth} y={baseline} />
      </svg>

      <DotCanvas left={PLOT_LEFT} top={laneTop} width={plotWidth} height={laneHeight} layers={layers} />

      <svg width={width} height={height} className="absolute inset-0 block overflow-visible" aria-hidden="true">
        {fences.map((fence) => (
          <line key={fence.key} x1={fence.x} x2={fence.x} y1={laneTop - 4} y2={baseline} className="stroke-foreground/60" />
        ))}
        {fenceLabels.map((label) => (
          <text key={label.text} x={label.x} y={laneTop - 7} textAnchor={label.anchor} className="fill-muted-foreground text-[11px] tabular-nums">
            {label.text}
          </text>
        ))}
        {extremes.map((extreme) => (
          <g key={extreme.index}>
            <circle cx={extreme.x} cy={extreme.y} r={4} className="fill-primary stroke-background" strokeWidth={1.5} />
            {extreme.index === marked ? null : halo(extreme.text, extreme.x + (extreme.anchor === 'end' ? -8 : 8), extreme.y + 4, extreme.anchor, 'fill-foreground text-[11px] font-medium')}
          </g>
        ))}
        {marked >= 0 && Number.isFinite(xs[marked]!) ? (
          <circle cx={PLOT_LEFT + xs[marked]!} cy={laneTop + ys[marked]!} r={5.5} className={isUnusual(marked) ? 'fill-primary stroke-foreground' : 'fill-muted-foreground stroke-foreground'} strokeWidth={1.5} />
        ) : null}
      </svg>

      {/* The pointer's layer, over the plot only. */}
      <div className="absolute touch-pan-y" style={{ left: PLOT_LEFT, top: laneTop, width: plotWidth, height: laneHeight }} {...handlers} />

      {hovered >= 0 && markedName ? (
        <ChartTip x={PLOT_LEFT + xs[hovered]!} y={laneTop + ys[hovered]!} boxWidth={width}>
          <TipLines
            value={formatValue(markedValue, unit)}
            name={markedName.context ? `${markedName.name}, ${markedName.context}` : markedName.name}
            lines={[summary.median > 0 ? t`${formatFactor(markedValue / summary.median)} mediana` : undefined]}
          />
        </ChartTip>
      ) : null}
    </div>
  )
}
