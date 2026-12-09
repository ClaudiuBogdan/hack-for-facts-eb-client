import { useMemo } from 'react'
import { t } from '@lingui/core/macro'
import type { ReportVector } from '../model/input'
import { formatTick, formatValue, medianFactorText } from '../stats/format'
import { axisPosition, hashUnit, type Axis } from '../stats/scale'
import type { Summary, Unusual } from '../stats/stats'
import { DotCanvas, type DotLayer } from './dot-canvas'
import { NARROW_WIDTH, PLOT_LEFT, PLOT_RIGHT, ZERO_LANE_LABEL, type PlaceName } from './report-layout'
import { BottomAxis, ChartTip, TipLines } from './report-parts'
import { useNearestDot } from './use-nearest-dot'

/**
 * The strip plot of „Valori neobișnuite”: one dot per place on the histogram's own axis, the unusual ones in navy, with
 * the rule's two fences drawn. Each dot is jittered up and down by a number made from its code, so a dot never moves
 * between renders or devices. On a logarithmic axis the values of 0 or less, which it cannot place, stand in a lane of
 * their own at its left, as the histogram's zero columns do: every place is a dot. Dots on a canvas (thousands of them), everything else SVG above it. Hidden from assistive
 * tech: the ranked list under it says the same and carries the links.
 */

const LABEL_LANE = 20
const AXIS_BAND = 22
/** An 11 px label's width per character, near enough to place it. */
const CHAR_WIDTH = 6.1
const ZERO_LANE = 24
const ZERO_GAP = 12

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
  /** A place pointed at in the list beside the chart. */
  readonly activeKey?: string
}

export function StripChart({ vector, axis, summary, unusual, unit, nameOf, width, activeKey }: Readonly<StripChartProps>) {
  const narrow = width < NARROW_WIDTH
  const laneHeight = narrow ? 60 : 76
  const n = vector.values.length
  const zeroLane = axis.scale === 'log' && n > 0 && !(vector.values[0]! > 0)
  const laneOffset = zeroLane ? ZERO_LANE + ZERO_GAP : 0
  const plotLeft = PLOT_LEFT + laneOffset
  const plotWidth = Math.max(40, width - plotLeft - PLOT_RIGHT)
  const laneTop = LABEL_LANE
  const baseline = laneTop + laneHeight
  const height = baseline + AXIS_BAND

  // Positions inside the canvas (the lane for 0 or less, then the plot): x along the axis, y jittered within the lane.
  const { xs, ys } = useMemo(() => {
    const px = new Float64Array(n)
    const py = new Float64Array(n)
    for (let index = 0; index < n; index += 1) {
      const value = vector.values[index]!
      const key = vector.keys[index]!
      px[index] = zeroLane && !(value > 0) ? ZERO_LANE / 2 + (hashUnit(`${key}:x`) - 0.5) * (ZERO_LANE - 8) : laneOffset + axisPosition(axis, value) * plotWidth
      py[index] = 5 + hashUnit(key) * (laneHeight - 10)
    }
    return { xs: px, ys: py }
  }, [axis, laneHeight, laneOffset, n, plotWidth, vector, zeroLane])

  // The values left out of a logarithmic rule (`[0, lowStart)`, 0 or less) are neither usual nor far: drawn as usual.
  const isUnusual = (index: number) => (index >= unusual.lowStart && index < unusual.lowEnd) || index >= unusual.highStart
  const layers = useMemo<DotLayer[]>(() => {
    const usual: number[] = []
    const far: number[] = []
    for (let index = 0; index < n; index += 1) ((index >= unusual.lowStart && index < unusual.lowEnd) || index >= unusual.highStart ? far : usual).push(index)
    return [
      { x: xs, y: ys, order: usual, token: 'muted-foreground', alpha: n > 800 ? 0.3 : 0.55, radius: narrow ? 1.6 : 1.9 },
      { x: xs, y: ys, order: far, token: 'primary', alpha: 0.8, radius: narrow ? 2.4 : 2.8 },
    ]
  }, [n, narrow, unusual.highStart, unusual.lowEnd, unusual.lowStart, xs, ys])

  const { hovered, handlers } = useNearestDot(xs, ys, 14)
  const activeIndex = activeKey === undefined ? -1 : vector.keys.indexOf(activeKey)
  const marked = hovered >= 0 ? hovered : activeIndex

  const xOf = (value: number) => plotLeft + axisPosition(axis, value) * plotWidth
  const clampX = (x: number) => Math.min(plotLeft + plotWidth, Math.max(plotLeft, x))
  const lowerX = unusual.lower === undefined ? Number.NaN : xOf(unusual.lower)
  const upperX = unusual.upper === undefined ? Number.NaN : xOf(unusual.upper)
  const usualFrom = Number.isFinite(lowerX) ? clampX(lowerX) : PLOT_LEFT
  const usualTo = Number.isFinite(upperX) ? clampX(upperX) : plotLeft + plotWidth
  const fenceVisible = (x: number) => Number.isFinite(x) && x >= plotLeft && x <= plotLeft + plotWidth

  // The fences' words sit above the lane, turned away from the usual zone; near an edge they turn inwards, and when
  // the two would run into each other (a linear scale puts both fences at the left) they are said as one.
  const lowerFence = unusual.lower === undefined ? '' : formatTick(unusual.lower)
  const upperFence = unusual.upper === undefined ? '' : formatTick(unusual.upper)
  const fences = [
    { key: 'lower', x: lowerX, text: lowerFence === '' ? '' : t`below ${lowerFence}`, outward: -1 },
    { key: 'upper', x: upperX, text: upperFence === '' ? '' : t`above ${upperFence}`, outward: 1 },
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
        { index: unusual.lowCount > 0 ? unusual.lowStart : -1, low: true },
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
        const anchor = fitsLeft ? 'end' : fitsRight ? 'start' : undefined
        return anchor ? [{ index, x, y, text, anchor: anchor as 'start' | 'end' }] : []
      })
  const markedName = marked >= 0 ? nameOf(vector.keys[marked]!) : undefined
  const markedValue = marked >= 0 ? vector.values[marked]! : 0
  const factor = marked >= 0 ? medianFactorText(markedValue, summary.median) : undefined

  return (
    <div className="relative select-none" style={{ height }} data-chart="strip">
      <svg width={width} height={height} className="absolute inset-0 block overflow-visible" aria-hidden="true">
        {/* Where the rule calls a value usual: between its fences. */}
        <rect x={usualFrom} y={laneTop} width={Math.max(0, usualTo - usualFrom)} height={laneHeight} className="fill-foreground/[0.04]" />
        <BottomAxis axis={axis} left={plotLeft} width={plotWidth} y={baseline} />
        {zeroLane ? (
          <g>
            <line x1={PLOT_LEFT} x2={PLOT_LEFT + ZERO_LANE} y1={baseline} y2={baseline} className="stroke-foreground/30" />
            <text x={PLOT_LEFT + ZERO_LANE / 2} y={baseline + 16} textAnchor="middle" className="fill-muted-foreground text-[11px] tabular-nums">
              {ZERO_LANE_LABEL}
            </text>
          </g>
        ) : null}
      </svg>

      <DotCanvas left={PLOT_LEFT} top={laneTop} width={laneOffset + plotWidth} height={laneHeight} layers={layers} />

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
      <div className="absolute touch-pan-y" style={{ left: PLOT_LEFT, top: laneTop, width: laneOffset + plotWidth, height: laneHeight }} {...handlers} />

      {hovered >= 0 && markedName ? (
        <ChartTip x={PLOT_LEFT + xs[hovered]!} y={laneTop + ys[hovered]!} boxWidth={width}>
          <TipLines
            value={formatValue(markedValue, unit)}
            name={markedName.context ? `${markedName.name}, ${markedName.context}` : markedName.name}
            lines={[factor === undefined ? undefined : t`${factor} the median`]}
          />
        </ChartTip>
      ) : null}
    </div>
  )
}
