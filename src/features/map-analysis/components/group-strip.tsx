import { useMemo, useState } from 'react'
import type { ReportGroupRow } from '../model/input'
import { formatTick, formatValue } from '../stats/format'
import { axisPosition, type Axis } from '../stats/scale'
import { ZERO_LANE_LABEL, type PlaceName } from './report-layout'
import { ChartTip, TipLines } from './report-parts'
import { useElementWidth } from './use-element-width'

/**
 * A group's members as dots on one axis shared by every group, over the middle half and the median of all places.
 * Custom SVG: a few dots per row, each a real element with its own pointer target. Hidden from assistive tech: the row
 * opens to its members' list, which says the same.
 */

const STRIP_HEIGHT = 30
const STRIP_PAD = 8
/** On a logarithmic axis, the members of 0 or less stand in a lane of their own at its left, never dropped. */
const ZERO_LANE = 16
const ZERO_GAP = 8

/** Where a strip's axis starts and how wide it is, with or without the lane for 0 or less. */
function stripGeometry(context: GroupStripContext, width: number) {
  const plotLeft = STRIP_PAD + (context.zeroLane ? ZERO_LANE + ZERO_GAP : 0)
  const plotWidth = Math.max(0, width - plotLeft - STRIP_PAD)
  const axisX = (value: number) => plotLeft + axisPosition(context.axis, value) * plotWidth
  const xOf = (value: number) => (context.zeroLane && !(value > 0) ? STRIP_PAD + ZERO_LANE / 2 : axisX(value))
  return { plotLeft, plotWidth, axisX, xOf }
}

export interface GroupStripContext {
  /** The members' axis: the per-UAT series the groups are made from. */
  readonly axis: Axis
  readonly unit: string | undefined
  /** The middle half and the median of every place of that series, drawn behind each strip. */
  readonly q1: number
  readonly median: number
  readonly q3: number
  /** The axis is logarithmic and some member has a value of 0 or less: they get the lane at its left. */
  readonly zeroLane: boolean
}

export function GroupStrip({ row, context, nameOf }: Readonly<{ row: ReportGroupRow; context: GroupStripContext; nameOf: (key: string) => PlaceName }>) {
  const [ref, width] = useElementWidth<HTMLDivElement>()
  const [hovered, setHovered] = useState<string | null>(null)
  const middle = STRIP_HEIGHT / 2
  // The positions and every mark, built once per row, axis and width: a hover adds a ring and a tooltip, nothing else.
  const { dots, marks, hits } = useMemo(() => {
    const { plotLeft, axisX, xOf } = stripGeometry(context, width)
    // A quartile or the median of 0 or less sits in the „≤ 0” lane with those members: the band from the lane's left
    // edge (or to its right edge), the median at its centre.
    const bandX = (value: number, laneEdge?: 'start' | 'end') => {
      if (context.zeroLane && !(value > 0)) return laneEdge === 'start' ? STRIP_PAD : laneEdge === 'end' ? STRIP_PAD + ZERO_LANE : xOf(value)
      const x = axisX(value)
      return Number.isFinite(x) ? x : plotLeft
    }
    const placed = row.members.flatMap((member) => (member.value === undefined || !Number.isFinite(xOf(member.value)) ? [] : [{ key: member.key, value: member.value, x: xOf(member.value) }]))
    return {
      dots: placed,
      marks: (
        <>
          <rect x={bandX(context.q1, 'start')} y={middle - 8} width={Math.max(0, bandX(context.q3, 'end') - bandX(context.q1, 'start'))} height={16} className="fill-foreground/[0.07]" />
          {context.zeroLane ? <line x1={STRIP_PAD} x2={STRIP_PAD + ZERO_LANE} y1={middle} y2={middle} className="stroke-foreground/20" /> : null}
          <line x1={plotLeft} x2={width - STRIP_PAD} y1={middle} y2={middle} className="stroke-foreground/20" />
          <line x1={bandX(context.median)} x2={bandX(context.median)} y1={middle - 8} y2={middle + 8} className="stroke-foreground/45" />
          {/* The largest member is drawn last, on top; each dot wears a ring of the surface so neighbours stay apart. */}
          {[...placed].reverse().map((dot) => (
            <circle key={dot.key} cx={dot.x} cy={middle} r={4.5} className="fill-primary stroke-background" strokeWidth={1.5} />
          ))}
        </>
      ),
      hits: placed.map((dot) => (
        <circle
          key={`hit-${dot.key}`}
          data-hit=""
          cx={dot.x}
          cy={middle}
          r={12}
          fill="transparent"
          onPointerEnter={() => setHovered(dot.key)}
          onPointerLeave={() => setHovered((previous) => (previous === dot.key ? null : previous))}
          onPointerDown={() => setHovered(dot.key)}
        />
      )),
    }
  }, [context, middle, row.members, width])
  const tip = hovered === null ? undefined : dots.find((dot) => dot.key === hovered)
  const tipName = tip ? nameOf(tip.key) : undefined
  return (
    <div ref={ref} className="relative" style={{ height: STRIP_HEIGHT }} data-group-strip="">
      {width > 0 ? (
        <svg width={width} height={STRIP_HEIGHT} className="block overflow-visible" aria-hidden="true">
          {marks}
          {/* The pointed member, on top of the others. */}
          {tip ? <circle data-hover-ring="" cx={tip.x} cy={middle} r={5.5} className="pointer-events-none fill-primary stroke-foreground" strokeWidth={1.5} /> : null}
          {hits}
        </svg>
      ) : null}
      {tip && tipName ? (
        <ChartTip x={tip.x} y={middle - 6} boxWidth={width}>
          <TipLines value={formatValue(tip.value, context.unit)} name={tipName.context ? `${tipName.name}, ${tipName.context}` : tipName.name} />
        </ChartTip>
      ) : null}
    </div>
  )
}

/** The shared axis under the group strips, with fewer ticks than the big charts: the strip column is narrow. */
export function GroupStripAxis({ context }: Readonly<{ context: GroupStripContext }>) {
  const [ref, width] = useElementWidth<HTMLDivElement>()
  const { axisX, plotLeft } = stripGeometry(context, width)
  const ticks = context.axis.ticks.length > 4 ? context.axis.ticks.filter((_, index) => index % 2 === 0) : context.axis.ticks
  return (
    <div ref={ref} style={{ height: 20 }}>
      {width > 0 ? (
        <svg width={width} height={20} className="block overflow-visible" aria-hidden="true">
          {ticks.map((tick) => {
            const x = axisX(tick)
            // Beside the „≤ 0” lane a label centred on the axis start would run into the lane's own label.
            const anchor = context.zeroLane && x - plotLeft < ZERO_LANE ? 'start' : 'middle'
            return (
              <g key={tick}>
                <line x1={x} x2={x} y1={0} y2={4} className="stroke-foreground/30" />
                <text x={x} y={15} textAnchor={anchor} className="fill-muted-foreground text-[11px] tabular-nums">
                  {formatTick(tick)}
                </text>
              </g>
            )
          })}
          {context.zeroLane ? (
            <text x={STRIP_PAD + ZERO_LANE / 2} y={15} textAnchor="middle" className="fill-muted-foreground text-[11px] tabular-nums">
              {ZERO_LANE_LABEL}
            </text>
          ) : null}
        </svg>
      ) : null}
    </div>
  )
}
