import { getPoint, type Observation, type Series } from '@/features/eurostat/model'
import { cn } from '@/lib/utils'
import {
  HOME,
  differenceOf,
  differenceUnitShort,
  isBreak,
  percent,
  segmentsOf,
  signedNumber,
} from '../chart/math'
import { countryName, formatValue, type Metric } from '../labels'
import { spread } from './scale'

/** A name over its value, in the margin beside the plot. */
const LABEL_HEIGHT = 38

type Position = { readonly x: (year: number) => number; readonly y: (value: number) => number }
type Pair = { readonly home: readonly Observation[]; readonly other: readonly Observation[] }

type LineProps = Position & {
  readonly points: readonly Observation[]
  readonly className: string
  readonly width: number
  readonly dashed?: boolean
  /** For a value that no line reaches, when the line's own colour is too faint for a dot. */
  readonly loneClassName?: string
}

/** A value between two gaps becomes a line onto itself: its round cap draws a dot, wider than the line. */
export function Line({
  points,
  x,
  y,
  className,
  width,
  dashed = false,
  loneClassName = className,
}: LineProps) {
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
        className="fill-primary/10"
      />
    )
  })
}

/** Filled for Romania, hollow for the peer: the two never differ by colour alone. */
export function Dot({
  point,
  x,
  y,
  active,
}: Position & { readonly point: Observation; readonly active: boolean }) {
  if (point.value === null) return null
  return (
    <span
      className={cn(
        'absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-2',
        active ? 'size-3.5' : 'size-2',
        point.geo === HOME ? 'border-primary bg-primary' : 'border-chart-2 bg-background'
      )}
      style={{ left: percent(x(point.year)), top: percent(y(point.value)) }}
      aria-hidden="true"
    />
  )
}

/** From the year read: a level line from each value to its label in the margin, and a stem down to the year. */
export function Levels({ home, other, year, x, y }: Position & Pair & { readonly year: number }) {
  const left = percent(x(year))
  const levels = [...other, ...home].flatMap(({ geo, year: item, value }) =>
    item === year && value !== null ? [{ geo, top: y(value) }] : []
  )
  return (
    <div aria-hidden="true">
      <span
        className="absolute bottom-0 border-l border-foreground/30"
        style={{ left, top: percent(Math.max(0, ...levels.map(({ top }) => top))) }}
      />
      {levels.map(({ geo, top }) => (
        <span
          key={geo}
          className={cn(
            'absolute -right-2 border-t border-dashed',
            geo === HOME ? 'border-primary' : 'border-chart-2'
          )}
          style={{ left, top: percent(top) }}
        />
      ))}
    </div>
  )
}

type MarginProps = {
  readonly series: Series
  readonly peer: string
  readonly metric: Metric
  readonly year: number
  readonly height: number
  readonly y: (value: number) => number
}

/** Beside the plot, where nothing can lie under them: both names and values, and the measured distance between. */
export function Margin({ series, peer, metric, year, height, y }: MarginProps) {
  const points = [getPoint(series, HOME, year), getPoint(series, peer, year)]
    .flatMap(({ geo, value, flag }) => (value === null ? [] : [{ geo, value, flag, level: y(value) }]))
    .sort((a, b) => a.level - b.level)
  const difference = differenceOf(series, peer, year)
  const size = LABEL_HEIGHT / height
  const places = spread(
    points.map(({ level }) => level),
    size
  )
  const [upper, lower] = points
  const [first = 0, second = 0] = places
  // The index unit is too long for the margin beside its number, so it takes a second line.
  const stacked = metric.id === 'PPS'
  const hasRoom = second - first > size + (stacked ? 38 : 22) / height

  return (
    <div className="absolute inset-y-0 left-full w-24 tabular-nums" aria-hidden="true">
      {upper && lower ? (
        <span
          className="absolute left-2 w-px bg-foreground/60"
          style={{ top: percent(upper.level), height: percent(lower.level - upper.level) }}
        />
      ) : null}
      {points.map(({ geo, value, flag }, index) => (
        <span
          key={geo}
          className={cn(
            'absolute left-4 right-0 -translate-y-1/2 whitespace-nowrap',
            geo === HOME ? 'text-primary' : 'text-foreground'
          )}
          style={{ top: percent(places[index] ?? 0) }}
        >
          <span className="block truncate text-xs font-medium leading-4">{countryName(geo)}</span>
          <span className="block text-base font-bold leading-5">
            {formatValue(value, metric.id)}
            {flag ? <span className="text-xs font-normal"> {flag}</span> : null}
          </span>
        </span>
      ))}
      {difference !== null && hasRoom ? (
        <span
          className="absolute left-4 -translate-y-1/2 whitespace-nowrap text-xs font-medium leading-4 text-muted-foreground"
          style={{ top: percent((first + second) / 2) }}
        >
          {signedNumber(difference)}{' '}
          <span className={stacked ? 'block' : undefined}>{differenceUnitShort(metric.id)}</span>
        </span>
      ) : null}
    </div>
  )
}
