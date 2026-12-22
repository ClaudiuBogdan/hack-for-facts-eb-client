import { useId, useMemo, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { t } from '@lingui/core/macro'
import type { ClassBand } from '../model/input'
import { rampStops } from '../model/report-model'
import { countText, entityNoun, entityNounInSentence, formatCount, formatShare, formatTick, type EntityKind } from '../stats/format'
import { axisPosition, linearTicks, niceStep, type Axis } from '../stats/scale'
import type { Histogram, Summary } from '../stats/stats'
import { histogramColumns } from './histogram-columns'
import { NARROW_WIDTH, PLOT_LEFT, PLOT_RIGHT, axisCaption } from './report-layout'
import { BottomAxis, ChartTip, TipLines } from './report-parts'

/**
 * The histogram: custom SVG. Its bars sit on a continuous value axis (linear or logarithmic), with the median and
 * quartile marks and the map's colour band on the same axis; a category-axis chart library cannot place those.
 *
 * - Zeros and negatives left out of a logarithmic scale stand in their own columns to the left of the axis, counted on
 *   the same height scale, never logged.
 * - The pointer is read by its x position, so a 9 px bar on a phone is as easy to hit as a wide one; a tap or a click
 *   selects the bar (its places are listed under the chart).
 * - Keyboard: the chart is a list of bars (`listbox`); arrows move, Enter selects, Escape lets go. The bin table says
 *   the same.
 */

const LABEL_LANE = 24
const AXIS_BAND = 22
/** The map's colours under the axis: a quiet strip, so the loudest colours on the page stay small. */
const BAND_HEIGHT = 4
const BAND_OPACITY = 0.6
const EXTRA_WIDTH = 30
const EXTRA_GAP = 12

function ClassBandMarks({ band, axis, left, width, y }: Readonly<{ band: ClassBand; axis: Axis; left: number; width: number; y: number }>) {
  const gradientId = useId()
  if (band.kind === 'none') return null
  const clamp = (position: number) => Math.min(1, Math.max(0, Number.isNaN(position) ? 0 : position))
  if (band.kind === 'classes') {
    return (
      <g opacity={BAND_OPACITY} data-class-band="">
        {band.classes.map((entry) => {
          const from = clamp(axisPosition(axis, entry.min))
          const to = entry.max === null ? 1 : clamp(axisPosition(axis, entry.max))
          if (!(to > from)) return null
          return <rect key={entry.id} x={left + from * width} y={y} width={Math.max(1, (to - from) * width - 1)} height={BAND_HEIGHT} fill={entry.color} />
        })}
      </g>
    )
  }
  // A ramp is linear in the value, so on a logarithmic axis its stops are not evenly spaced: each sits at its value.
  const stops = rampStops(band, 12)
  return (
    <g opacity={BAND_OPACITY} data-class-band="">
      <defs>
        <linearGradient id={gradientId} gradientUnits="userSpaceOnUse" x1={left} x2={left + width} y1={0} y2={0}>
          {stops.map((stop) => (
            <stop key={stop.value} offset={clamp(axisPosition(axis, stop.value))} style={{ stopColor: `color-mix(in srgb, ${stop.to} ${Math.round(stop.mix * 100)}%, ${stop.from})` }} />
          ))}
        </linearGradient>
      </defs>
      <rect x={left} y={y} width={width} height={BAND_HEIGHT} fill={`url(#${gradientId})`} />
    </g>
  )
}

export interface HistogramChartProps {
  readonly histogram: Histogram
  readonly axis: Axis
  readonly summary: Summary
  readonly formatAxis?: (value: number) => string
  readonly unit: string | undefined
  readonly kind: EntityKind
  readonly band: ClassBand
  readonly width: number
  /** The selected column (an index into `histogramColumns`). */
  readonly selected: number | null
  readonly onSelect: (column: number | null) => void
}

export function HistogramChart({ histogram, axis, summary, formatAxis = formatTick, unit, kind, band, width, selected, onSelect }: Readonly<HistogramChartProps>) {
  // The column pointed at, with the bins it is one of: new bins (a resize, another scale) let it go.
  const [pointed, setActive] = useState<{ histogram: Histogram; column: number; x: number; y: number } | null>(null)
  const active = pointed !== null && pointed.histogram === histogram ? pointed : null
  const listId = useId()
  const columns = useMemo(() => histogramColumns(histogram, unit), [histogram, unit])
  const extras = columns.length - histogram.bins.length
  const narrow = width < NARROW_WIDTH
  const plotHeight = narrow ? 168 : 216
  const extrasWidth = extras > 0 ? extras * EXTRA_WIDTH + EXTRA_GAP : 0
  const plotLeft = PLOT_LEFT + extrasWidth
  const plotWidth = Math.max(40, width - plotLeft - PLOT_RIGHT)
  const plotTop = LABEL_LANE
  const baseline = plotTop + plotHeight
  const bandTop = baseline + AXIS_BAND
  const height = bandTop + (band.kind === 'none' ? 0 : BAND_HEIGHT) + 4

  const maxCount = Math.max(1, ...columns.map((column) => column.count))
  const countStep = niceStep(maxCount / 4)
  const countTop = Math.ceil(maxCount / countStep - 1e-9) * countStep
  const countTicks = linearTicks(0, countTop, 4).filter((tick) => Number.isInteger(tick))
  const yOf = (count: number) => baseline - (count / countTop) * plotHeight
  const xOf = (value: number) => plotLeft + axisPosition(axis, value) * plotWidth

  const rects = columns.map((column, index) => {
    if (column.kind !== 'bin') {
      const x = PLOT_LEFT + index * EXTRA_WIDTH
      return { x: x + 3, width: EXTRA_WIDTH - 8 }
    }
    const bin = histogram.bins[column.bin!]!
    const from = xOf(bin.x0)
    const to = xOf(bin.x1)
    // A bin of one value (the values above zero all alike, beside the zeros' column) is a bar as wide as that column's.
    if (!(bin.x1 > bin.x0)) return { x: from - (EXTRA_WIDTH - 8) / 2, width: EXTRA_WIDTH - 8 }
    // A 1 px surface gap between neighbours; a bar is never thinner than 1 px.
    return { x: from + 0.5, width: Math.max(1, to - from - 1) }
  })

  const columnAt = (x: number): number | null => {
    if (x < plotLeft) {
      const index = Math.floor((x - PLOT_LEFT) / EXTRA_WIDTH)
      return index >= 0 && index < extras ? index : null
    }
    if (histogram.bins.length === 0) return null
    const index = Math.floor(((x - plotLeft) / plotWidth) * histogram.bins.length)
    return extras + Math.min(histogram.bins.length - 1, Math.max(0, index))
  }

  const tipAnchor = (column: number) => {
    const rect = rects[column]!
    return { histogram, column, x: rect.x + rect.width / 2, y: yOf(columns[column]!.count) }
  }

  const onPointerMove = (event: PointerEvent<SVGRectElement>) => {
    const box = event.currentTarget.ownerSVGElement!.getBoundingClientRect()
    const column = columnAt(event.clientX - box.left)
    setActive((previous) => (column === null ? null : previous?.histogram === histogram && previous.column === column ? previous : tipAnchor(column)))
  }

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const current = active?.column ?? selected ?? -1
    const move = (next: number) => {
      event.preventDefault()
      if (columns.length > 0) setActive(tipAnchor(Math.min(columns.length - 1, Math.max(0, next))))
    }
    if (event.key === 'ArrowRight') move(current + 1)
    else if (event.key === 'ArrowLeft') move(current < 0 ? columns.length - 1 : current - 1)
    else if (event.key === 'Home') move(0)
    else if (event.key === 'End') move(columns.length - 1)
    else if ((event.key === 'Enter' || event.key === ' ') && active) {
      event.preventDefault()
      onSelect(selected === active.column ? null : active.column)
    } else if (event.key === 'Escape') {
      setActive(null)
      if (selected !== null) onSelect(null)
    }
  }

  // The marks above the plot: the median always; a quartile's letters only where they do not run into the median's.
  const medianWord = t`the median`
  const median = `${medianWord} ${formatAxis(summary.median)}`
  const medianX = xOf(summary.median)
  const medianWidth = median.length * 6.1
  const medianAnchor = medianX - medianWidth / 2 < plotLeft ? 'start' : medianX + medianWidth / 2 > plotLeft + plotWidth ? 'end' : 'middle'
  const marksShown = histogram.bins.length > 1 && Number.isFinite(medianX)
  const quartiles = [
    { key: 'q1', value: summary.q1, label: 'Q1' },
    { key: 'q3', value: summary.q3, label: 'Q3' },
  ]
    .map((mark) => ({ ...mark, x: xOf(mark.value) }))
    .filter((mark) => Number.isFinite(mark.x))
  const q1 = quartiles[0]
  const q3 = quartiles[1]
  const activeColumn = active ? columns[active.column] : undefined
  const noun = entityNoun(kind)
  const nounInSentence = entityNounInSentence(kind)
  const share = activeColumn ? formatShare(activeColumn.count, summary.n) : ''

  return (
    <div className="relative select-none" style={{ height }}>
      <div
        role="listbox"
        tabIndex={0}
        aria-label={t`Histogram: ${nounInSentence} by range of values. The arrow keys change the range, Enter chooses it.`}
        aria-activedescendant={active ? `${listId}-${active.column}` : undefined}
        onKeyDown={onKeyDown}
        onBlur={() => setActive(null)}
        className="rounded-sm focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
      >
        <svg width={width} height={height} className="block overflow-visible">
          {/* Quiet horizontal grid and the count axis. */}
          {countTicks.map((tick) => (
            <g key={tick}>
              <line x1={PLOT_LEFT} x2={plotLeft + plotWidth} y1={yOf(tick)} y2={yOf(tick)} className={tick === 0 ? 'stroke-transparent' : 'stroke-foreground/[0.07]'} />
              <text x={PLOT_LEFT - 8} y={yOf(tick) + 4} textAnchor="end" className="fill-muted-foreground text-[11px] tabular-nums">
                {formatCount(tick)}
              </text>
            </g>
          ))}
          <text x={0} y={12} className="fill-muted-foreground text-[11px]">
            {noun}
          </text>

          {/* The middle half of the values, between the quartiles: a wash behind the bars. */}
          {marksShown && q1 && q3 && q3.x > q1.x ? <rect x={q1.x} y={plotTop} width={q3.x - q1.x} height={plotHeight} className="fill-foreground/[0.045]" /> : null}

          {active ? <rect x={rects[active.column]!.x - 1} y={plotTop} width={rects[active.column]!.width + 2} height={plotHeight} className="fill-foreground/[0.07]" /> : null}

          {columns.map((column, index) => {
            const rect = rects[index]!
            const top = yOf(column.count)
            const barHeight = baseline - top
            const dimmed = selected !== null && selected !== index
            return (
              <rect
                key={`${column.kind}-${column.bin ?? ''}`}
                id={`${listId}-${index}`}
                role="option"
                aria-selected={selected === index}
                aria-label={`${column.label}: ${countText(kind, column.count)}`}
                x={rect.x}
                // A value above zero always shows: at least 1.5 px of bar.
                y={column.count > 0 ? Math.min(top, baseline - 1.5) : baseline}
                width={rect.width}
                height={column.count > 0 ? Math.max(1.5, barHeight) : 0}
                className={dimmed ? 'fill-primary/30' : 'fill-primary'}
              />
            )
          })}

          {/* The quartiles and the median, over the bars. */}
          {marksShown
            ? quartiles.map((mark) => {
                // The letters sit inside the plot's top, turned away from the median, where no bar reaches them.
                const outward = mark.key === 'q1' ? -1 : 1
                const roomy = mark.key === 'q1' ? mark.x - plotLeft > 22 : plotLeft + plotWidth - mark.x > 22
                return (
                  <g key={mark.key}>
                    <line x1={mark.x} x2={mark.x} y1={plotTop} y2={baseline} className="stroke-foreground/35" />
                    {roomy ? (
                      <text
                        x={mark.x + outward * 5}
                        y={plotTop + 11}
                        textAnchor={outward < 0 ? 'end' : 'start'}
                        paintOrder="stroke"
                        strokeWidth={3}
                        strokeLinejoin="round"
                        className="fill-muted-foreground stroke-background text-[11px]"
                      >
                        {mark.label}
                      </text>
                    ) : null}
                  </g>
                )
              })
            : null}
          {marksShown ? (
            <g>
              <line x1={medianX} x2={medianX} y1={plotTop - 4} y2={baseline} className="stroke-foreground" strokeWidth={1.5} />
              <text x={medianX} y={plotTop - 8} textAnchor={medianAnchor} className="fill-foreground text-[11px] font-medium tabular-nums">
                {median}
              </text>
            </g>
          ) : null}

          {/* The extras' own baseline and names, apart from the value axis. */}
          {extras > 0 ? (
            <g>
              <line x1={PLOT_LEFT} x2={PLOT_LEFT + extras * EXTRA_WIDTH - 2} y1={baseline} y2={baseline} className="stroke-foreground/30" />
              {columns.slice(0, extras).map((column, index) => (
                <text key={column.kind} x={PLOT_LEFT + index * EXTRA_WIDTH + EXTRA_WIDTH / 2 - 1} y={baseline + 16} textAnchor="middle" className="fill-muted-foreground text-[11px] tabular-nums">
                  {column.kind === 'zero' ? '0' : '< 0'}
                </text>
              ))}
            </g>
          ) : null}

          {histogram.bins.length > 0 ? <BottomAxis axis={axis} format={formatAxis} left={plotLeft} width={plotWidth} y={baseline} /> : null}
          <ClassBandMarks band={band} axis={axis} left={plotLeft} width={plotWidth} y={bandTop} />

          <rect
            x={PLOT_LEFT}
            y={0}
            width={Math.max(0, width - PLOT_LEFT)}
            height={baseline + AXIS_BAND}
            fill="transparent"
            className="cursor-pointer"
            onPointerMove={onPointerMove}
            onPointerLeave={() => setActive(null)}
            onClick={(event) => {
              const box = event.currentTarget.ownerSVGElement!.getBoundingClientRect()
              const column = columnAt(event.clientX - box.left)
              if (column === null) return
              setActive(tipAnchor(column))
              onSelect(selected === column ? null : column)
            }}
          />
        </svg>
      </div>
      {active && activeColumn ? (
        <ChartTip x={active.x} y={Math.max(plotTop, active.y)} boxWidth={width}>
          <TipLines value={countText(kind, activeColumn.count)} name={activeColumn.label} lines={[t`${share} of the total`]} />
        </ChartTip>
      ) : null}
    </div>
  )
}

/** Under the chart: what the axis is in, and what the coloured band is. */
export function HistogramCaption({ unit, axis, band }: Readonly<{ unit: string | undefined; axis: Axis; band: ClassBand }>) {
  const caption = axisCaption(unit, axis)
  return (
    <p className="mt-1 flex flex-wrap justify-between gap-x-4 text-xs text-muted-foreground" style={{ paddingLeft: PLOT_LEFT, paddingRight: PLOT_RIGHT }}>
      <span>{caption}</span>
      {band.kind === 'none' ? null : <span>{t`The band under the axis: the map's colours`}</span>}
    </p>
  )
}
