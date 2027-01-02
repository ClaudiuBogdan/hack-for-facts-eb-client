import { useEffect, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { useLingui } from '@lingui/react'
import { percent } from '@/features/eurostat/explorer/chart/math'
import { clamp } from '@/features/eurostat/explorer/comparison/scale'
import { flagLabel } from '@/features/eurostat/explorer/labels'
import { niceScale } from '@/features/statistics/lib/period-chart'
import { cn } from '@/lib/utils'
import type { Point } from '../series'
import { formatDecimal, formatShort } from './numbers'
import { formatPeriod, periodTicks } from './periods'

/** Room around the plot, so a point at an edge is whole. */
const SIDE = 0.03
const INSET = 0.05
/** With more points than this, dots would hide the line. */
const DOTTED = 40

interface Mark {
  readonly index: number
  readonly value: number
}

/** The runs a line may join: a missing value ends one, and a break in the series (`b`) opens another. */
function runsOf(
  points: readonly Point[],
  positions: readonly number[],
  businessDays: boolean
): readonly (readonly Mark[])[] {
  const runs: Mark[][] = []
  let isOpen = false
  points.forEach(({ value, flag }, index) => {
    if (value === null) {
      isOpen = false
      return
    }
    const mark = { index, value: Number(value) }
    const step = positions[index] - positions[index - 1]
    const weekend = businessDays && step === 3 && new Date(points[index].period).getUTCDay() === 1
    if (isOpen && (step === 1 || weekend) && !flag.includes('b')) runs[runs.length - 1].push(mark)
    else runs.push([mark])
    isOpen = true
  })
  return runs
}

// A missing period still takes space. Weeks start on Monday in the ISO calendar.
function position(period: string) {
  const year = Number(period.slice(0, 4))
  const n = Number(period.slice(6))
  if (period.length === 4) return year
  switch (period[5]) {
    case 'Q':
      return year * 4 + n
    case 'T':
      return year * 3 + n
    case 'S':
      return year * 2 + n
    case 'W': {
      const jan4 = Date.UTC(year, 0, 4)
      const monday = jan4 / 86400000 - ((new Date(jan4).getUTCDay() + 6) % 7)
      return Math.floor(monday / 7) + n
    }
    default:
      return period.length === 7 ? year * 12 + Number(period.slice(5)) : Date.parse(period) / 86400000
  }
}

interface TrendProps {
  readonly businessDays: boolean
  /** One frequency, in order, with at least one value. */
  readonly points: readonly Point[]
  readonly period: string
  readonly onPeriod: (period: string) => void
  /** What the line is, for a screen reader. */
  readonly label: string
}

/** One published series over its own periods. Nothing is filled in between two values. */
export function Trend({ points, period, onPeriod, label, businessDays }: TrendProps) {
  const { i18n } = useLingui()
  const [pointed, setHovered] = useState<number | null>(null)
  // The series can change under a still pointer, and the new one may be shorter.
  const hovered = pointed !== null && pointed < points.length ? pointed : null
  const isHovering = hovered !== null
  // The mouse can rest on the plot while the focus is elsewhere, so Escape is heard on the whole page.
  useEffect(() => {
    if (!isHovering) return
    const onEscape = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') setHovered(null)
    }
    document.addEventListener('keydown', onEscape)
    return () => document.removeEventListener('keydown', onEscape)
  }, [isHovering])

  const last = points.length - 1
  const selected = Math.max(
    0,
    points.findIndex((point) => point.period === period)
  )
  const positions = points.map((point) => position(point.period))
  const runs = runsOf(points, positions, businessDays)
  const marks = runs.flat()
  const values = marks.map(({ value }) => value)
  // Reduced, not spread: a daily series can have more values than a call may have arguments.
  const { from, to, ticks } = niceScale(
    values.reduce((a, b) => Math.min(a, b), Infinity),
    values.reduce((a, b) => Math.max(a, b), -Infinity),
    6
  )
  const x = (index: number) =>
    last === 0 ? 0.5 : SIDE + ((1 - 2 * SIDE) * (positions[index] - positions[0])) / (positions[last] - positions[0])
  const y = (value: number) => INSET + ((1 - 2 * INSET) * (to - value)) / (to - from || 1)
  const lonely = new Set(runs.flatMap((run) => (run.length === 1 ? [run[0].index] : [])))
  const dots = marks.filter(({ index }) => index === selected || points.length <= DOTTED || lonely.has(index))
  const read = hovered === null ? undefined : points[hovered]
  const isBroken = runs.some((run, order) => order > 0 && points[run[0].index].flag.includes('b'))

  const indexAt = (event: { readonly clientX: number; readonly currentTarget: HTMLElement }) => {
    const { left, width } = event.currentTarget.getBoundingClientRect()
    const fraction = clamp((event.clientX - left) / width)
    let low = 0,
      high = last
    while (low < high) {
      const middle = Math.floor((low + high) / 2)
      if (fraction < (x(middle) + x(middle + 1)) / 2) high = middle
      else low = middle + 1
    }
    return low
  }
  const onMove = (event: PointerEvent<HTMLDivElement>) => {
    // A tap selects at once, so only the mouse previews.
    if (event.pointerType === 'mouse') setHovered(indexAt(event))
  }
  const onKey = (event: KeyboardEvent) => {
    const targets: Readonly<Record<string, number>> = {
      ArrowLeft: selected - 1,
      ArrowDown: selected - 1,
      ArrowRight: selected + 1,
      ArrowUp: selected + 1,
      PageDown: selected - 10,
      PageUp: selected + 10,
      Home: 0,
      End: last,
    }
    const target = targets[event.key]
    if (target === undefined) return
    event.preventDefault()
    setHovered(null)
    const next = clamp(target, 0, last)
    if (next !== selected) onPeriod(points[next].period)
  }
  const describe = ({ period: at, value, flag }: Point) =>
    [formatPeriod(i18n, at), value === null ? t`fără valoare` : formatDecimal(i18n, value), flag ? flagLabel(flag) : '']
      .filter(Boolean)
      .join(', ')

  return (
    <div>
      <div className="pr-4 pl-16 @3xl/comparison:pr-8">
        <div
          role="slider"
          tabIndex={0}
          aria-label={label}
          aria-valuemin={0}
          aria-valuemax={last}
          aria-valuenow={selected}
          aria-valuetext={describe(points[selected])}
          onKeyDown={onKey}
          onPointerMove={onMove}
          onPointerLeave={() => setHovered(null)}
          onClick={(event) => {
            setHovered(null)
            onPeriod(points[indexAt(event)].period)
          }}
          className="cursor-pointer touch-pan-y rounded-sm select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <div className="relative h-64 @3xl/comparison:h-80">
            {ticks.map((tick) => (
              <div
                key={tick}
                className={cn('absolute inset-x-0 border-t', tick === 0 && 'border-foreground/40')}
                style={{ top: percent(y(tick)) }}
              >
                <span className="absolute right-full -translate-y-1/2 pr-2 text-xs whitespace-nowrap text-muted-foreground tabular-nums">
                  {formatShort(i18n, tick)}
                </span>
              </div>
            ))}
            <span
              className="absolute inset-y-0 border-l border-foreground/30"
              style={{ left: percent(x(selected)) }}
              aria-hidden="true"
            />
            {hovered === null || hovered === selected ? null : (
              <span
                className="absolute inset-y-0 border-l border-dashed border-foreground/30"
                style={{ left: percent(x(hovered)) }}
                aria-hidden="true"
              />
            )}
            <svg
              viewBox="0 0 1000 1000"
              preserveAspectRatio="none"
              className="absolute inset-0 size-full overflow-hidden"
              aria-hidden="true"
            >
              {runs.map((run) => (
                <polyline
                  key={run[0].index}
                  points={run.map(({ index, value }) => `${x(index) * 1000},${y(value) * 1000}`).join(' ')}
                  fill="none"
                  className="stroke-primary"
                  strokeWidth={points.length > DOTTED ? 2 : 2.5}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  vectorEffect="non-scaling-stroke"
                />
              ))}
            </svg>
            {dots.map(({ index, value }) => (
              <span
                key={index}
                className={cn(
                  'absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-primary bg-primary',
                  index === selected ? 'size-3.5' : 'size-2'
                )}
                style={{ left: percent(x(index)), top: percent(y(value)) }}
                aria-hidden="true"
              />
            ))}
            {read === undefined || hovered === null ? null : (
              <div
                // Shifted by its own place along the plot, so it never leaves the plot at either end.
                style={{ left: percent(x(hovered)), translate: `${percent(-x(hovered))} 0` }}
                className="pointer-events-none absolute top-0 z-10 rounded-sm border bg-popover px-2.5 py-2 text-xs whitespace-nowrap text-popover-foreground tabular-nums shadow-md"
                aria-hidden="true"
              >
                <span className="text-muted-foreground">{formatPeriod(i18n, read.period)}</span>
                <span className="ml-2 font-semibold">
                  {read.value === null ? <Trans>fără valoare</Trans> : formatDecimal(i18n, read.value)}
                </span>
                {read.flag ? <span className="block text-muted-foreground">{flagLabel(read.flag)}</span> : null}
              </div>
            )}
          </div>
          <div className="relative mt-2 h-5 text-xs text-muted-foreground tabular-nums" aria-hidden="true">
            {periodTicks(points.map((point) => point.period)).map(({ index, label: text }) => (
              <span
                key={index}
                style={{ left: percent(x(index)), translate: `${percent(-x(index))} 0` }}
                className="absolute whitespace-nowrap"
              >
                {text}
              </span>
            ))}
          </div>
        </div>
      </div>
      {isBroken ? (
        <p className="mt-2 text-xs text-muted-foreground">
          <Trans>O ruptură de serie întrerupe linia. Valorile de o parte și de alta nu sunt direct comparabile.</Trans>
        </p>
      ) : null}
    </div>
  )
}
