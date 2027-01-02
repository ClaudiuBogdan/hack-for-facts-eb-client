import { periodTicks } from '@/features/eurostat/dataset/explore/periods'
import { cn } from '@/lib/utils'
import { percent } from '../chart/math'
import type { Measure } from '../labels'

/** As many years as can stand side by side under the plot of a wide page. */
const MOST_YEARS = 14

/**
 * How far a label stays from the one of the selected period, as fractions of a wide and of a narrow plot. `2026-10` is
 * wider than a year.
 */
const CLEARANCE = { wide: 0.16, narrow: 0.33, narrowCode: 0.5 } as const

/** The same between two of a few years on a narrow plot. Years within two points of each other stay further apart. */
const clearanceOf = (points: number) => (points < 3 ? 0.3 : 0.25)

type Props = {
  readonly years: readonly number[]
  readonly year: number
  /** The year under the pointer. */
  readonly previewed: number | null
  readonly metric: Measure
  readonly x: (year: number) => number
}

const LABEL = 'absolute -translate-x-1/2 whitespace-nowrap rounded-sm px-1 py-0.5'
const SELECTED = 'bg-muted font-semibold text-foreground'

/** The periods under the plot: every one of a few years; otherwise the ends, some years between, and the selected one. */
export function PeriodAxis(props: Props) {
  const { years, metric } = props
  return (
    <div className="relative mt-2 h-6 text-xs tabular-nums" aria-hidden="true">
      {metric.isAnnual && years.length <= MOST_YEARS ? <EveryYear {...props} /> : <SomePeriods {...props} />}
    </div>
  )
}

type FlagRowProps = Pick<Props, 'years' | 'x'> & { readonly flagsAt: (year: number) => string }

/**
 * The flags of each year, under it, on a plot wide enough to keep them apart. Elsewhere the figures, the tooltip and the
 * table still carry them.
 */
export function FlagRow({ years, x, flagsAt }: FlagRowProps) {
  const marks = years.map((year) => ({ year, text: flagsAt(year) })).filter(({ text }) => text !== '')
  const closest = marks.reduce(
    (least, { year }, index) => (index === 0 ? least : Math.min(least, x(year) - x(marks[index - 1].year))),
    1
  )
  if (marks.length === 0 || closest < 0.02) return null
  return (
    <div
      className={cn(
        'relative h-4 text-[11px] leading-4 text-muted-foreground',
        closest < 0.035 ? '@max-2xl/plot:hidden' : closest < 0.07 && '@max-md/plot:hidden'
      )}
      aria-hidden="true"
    >
      {marks.map(({ year, text }) => (
        <span key={year} className="absolute -translate-x-1/2" style={{ left: percent(x(year)) }}>
          {text}
        </span>
      ))}
    </div>
  )
}

function EveryYear({ years, year, previewed, x }: Props) {
  const last = years.length - 1
  const middle = Math.round(last / 2)
  const selected = years.indexOf(year)
  const isNear = (index: number, other: number) =>
    index !== other && Math.abs(x(years[index]) - x(years[other])) < clearanceOf(Math.abs(index - other))
  // At phone widths, keep the endpoints and midpoint clear of the active year, and the midpoint clear of the endpoints.
  const fitsPhone = (index: number) =>
    [0, middle, last].includes(index) &&
    !isNear(index, selected) &&
    (index !== middle || [0, last].includes(middle) || ![0, last].some((end) => isNear(middle, end)))
  return years.map((item, index) => (
    <span
      key={item}
      className={cn(
        LABEL,
        item === year ? SELECTED : 'text-muted-foreground',
        item === previewed && 'text-foreground',
        item !== year && !fitsPhone(index) && '@max-md/plot:hidden'
      )}
      style={{ left: percent(x(item)) }}
    >
      {item}
    </span>
  ))
}

function SomePeriods({ years, year, metric, x }: Props) {
  const last = years.length - 1
  const narrow = metric.isAnnual ? CLEARANCE.narrow : CLEARANCE.narrowCode
  const ticks = periodTicks(years.map((item) => metric.periodCode(item))).flatMap(({ index, label }) => {
    const item = years[index]
    const distance = Math.abs(x(item) - x(year))
    if (item === year || distance < CLEARANCE.wide) return []
    const isEnd = index === 0 || index === last
    return [{ item, label, isWideOnly: !isEnd || distance < narrow }]
  })
  return (
    <>
      {ticks.map(({ item, label, isWideOnly }) => (
        <span
          key={item}
          className={cn(LABEL, 'text-muted-foreground', isWideOnly && '@max-md/plot:hidden')}
          style={{ left: percent(x(item)) }}
        >
          {label}
        </span>
      ))}
      <span className={cn(LABEL, SELECTED)} style={{ left: percent(x(year)) }}>
        {metric.periodCode(year)}
      </span>
    </>
  )
}
