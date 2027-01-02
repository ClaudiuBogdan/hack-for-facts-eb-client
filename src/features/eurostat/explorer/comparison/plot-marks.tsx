import { getPoint, homeOf, type Comparable, type Observation } from '@/features/eurostat/model'
import { cn } from '@/lib/utils'
import { isBreak, percent, segmentsOf } from '../chart/math'
import type { Measure } from '../labels'
import { spread } from './scale'

/** A name over its value, in the margin beside the plot. */
const LABEL_HEIGHT = 38

/** The plot at its lowest, `h-72` on a narrow page. On a taller plot, labels that would touch only stand further apart. */
const PLOT_HEIGHT = 288

type Position = {
  readonly x: (year: number) => number
  readonly y: (value: number) => number
}
type Pair = {
  readonly home: readonly Observation[]
  readonly other: readonly Observation[]
}

type LineProps = Position & {
  readonly points: readonly Observation[]
  readonly className: string
  readonly width: number
  readonly dashed?: boolean
  /** For a value that no line reaches, when the line's own colour is too faint for a dot. */
  readonly loneClassName?: string
}

/** A value between two gaps becomes a line onto itself: its round cap draws a dot, wider than the line. */
export function Line({ points, x, y, className, width, dashed = false, loneClassName = className }: LineProps) {
  return segmentsOf(points).map((segment) => {
    const lone = segment.length === 1
    const spots = segment.map(({ year, value }) => `${x(year) * 1000},${y(value ?? 0) * 1000}`)
    return (
      <polyline
        key={segment[0]?.year}
        points={(lone ? [...spots, ...spots] : spots).join(' ')}
        fill="none"
        className={lone ? loneClassName : className}
        strokeWidth={lone ? width + 4 : width}
        strokeDasharray={dashed && !lone ? '4 4' : undefined}
        strokeLinejoin="round"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
    )
  })
}

/** The surface between the two lines, only where both are drawn. Where they cross, it closes and opens again. */
export function Gap({ home, other, x, y }: Position & Pair) {
  return home.map((end, index) => {
    const start = home[index - 1]
    const from = other[index - 1]
    const to = other[index]
    if (!start || !from || !to || end.year !== start.year + 1 || isBreak(end) || isBreak(to)) return null
    const corners = [start, end, to, from]
    if (corners.some(({ value }) => value === null)) return null
    return (
      <polygon
        key={end.year}
        points={corners.map(({ year, value }) => `${x(year) * 1000},${y(value ?? 0) * 1000}`).join(' ')}
        className="fill-primary/7"
      />
    )
  })
}

type DotProps = Position & {
  readonly point: Observation
  /** The point belongs to the home place. */
  readonly own: boolean
  readonly active: boolean
}

/** Filled for the home place, hollow for the peer: the two never differ by colour alone. */
export function Dot({ point, own, x, y, active }: DotProps) {
  if (point.value === null) return null
  return (
    <span
      className={cn(
        'absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-2',
        active ? 'size-3.5' : 'size-2',
        own ? 'border-primary bg-primary' : 'border-chart-2 bg-background'
      )}
      style={{ left: percent(x(point.year)), top: percent(y(point.value)) }}
      aria-hidden="true"
    />
  )
}

/** From the year read: a level line from each value to its label in the margin, and a stem down to the year. */
export function Levels({ home, other, year, x, y }: Position & Pair & { readonly year: number }) {
  const left = percent(x(year))
  const levelsOf = (points: readonly Observation[], own: boolean) =>
    points.flatMap(({ geo, year: item, value }) =>
      item === year && value !== null ? [{ geo, own, top: y(value) }] : []
    )
  const levels = [...levelsOf(other, false), ...levelsOf(home, true)]
  return (
    <div aria-hidden="true">
      <span
        className="absolute bottom-0 border-l border-foreground/30"
        style={{
          left,
          top: percent(Math.max(0, ...levels.map(({ top }) => top))),
        }}
      />
      {levels.map(({ geo, own, top }) => (
        <span
          key={geo}
          className={cn('absolute -right-2 border-t border-dashed', own ? 'border-primary' : 'border-chart-2')}
          style={{ left, top: percent(top) }}
        />
      ))}
    </div>
  )
}

type MarginProps = {
  readonly series: Comparable
  readonly peer: string
  readonly metric: Measure
  readonly year: number
  readonly y: (value: number) => number
}

/** Beside the plot, where nothing can lie under them: both names over their values. */
export function Margin({ series, peer, metric, year, y }: MarginProps) {
  const home = homeOf(series)
  const points = [getPoint(series, home, year), getPoint(series, peer, year)]
    .flatMap(({ geo, value, flag }) =>
      value === null ? [] : [{ geo, text: metric.formatShort(value), flag, level: y(value) }]
    )
    .sort((a, b) => a.level - b.level)
  const places = spread(
    points.map(({ level }) => level),
    LABEL_HEIGHT / PLOT_HEIGHT
  )

  return (
    <div className="absolute inset-y-0 left-full w-24 tabular-nums" aria-hidden="true">
      {points.map(({ geo, text, flag }, index) => (
        <span
          key={geo}
          className={cn(
            'absolute left-4 right-0 -translate-y-1/2 whitespace-nowrap',
            geo === home ? 'text-primary' : 'text-foreground'
          )}
          style={{ top: percent(places[index] ?? 0) }}
        >
          <span className="block truncate text-xs font-medium leading-4">{metric.placeName(geo)}</span>
          {/* „3,145 mld." would reach past the margin at the size of „6,8%". */}
          <span className={cn('block font-bold', text.length > 7 ? 'text-sm' : 'text-base', 'leading-5')}>
            {text}
            {flag ? <span className="text-xs font-normal"> {flag}</span> : null}
          </span>
        </span>
      ))}
    </div>
  )
}
