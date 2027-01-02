import { Trans } from '@lingui/react/macro'
import { MEMBERS, getPoint, type Comparable } from '@/features/eurostat/model'

type Years = { readonly series: Comparable; readonly years: readonly number[] }

type StripsProps = Years & {
  /** The year being read: its strip is the darkest. */
  readonly shown: number
  readonly x: (year: number) => number
  readonly y: (value: number) => number
  /** The distance between two years, as a fraction of the plot. */
  readonly step: number
}

/** The published member values of a year, in ascending order. The EU aggregate is not one of them. */
const valuesOf = (series: Comparable, year: number): readonly number[] =>
  MEMBERS.flatMap((geo) => getPoint(series, geo, year).value ?? []).sort((a, b) => a - b)

/** With fewer than half of the members, the middle of those reporting says little about the Union. */
const isSparse = (values: readonly number[]) => values.length < MEMBERS.length / 2

const medianOf = (sorted: readonly number[]) => {
  const middle = sorted.length / 2
  return (sorted[Math.ceil(middle) - 1] + sorted[Math.floor(middle)]) / 2
}

/** The quartiles as medians of the lower and upper halves; with an odd count the middle value is in neither. */
function middleHalfOf(values: readonly number[]) {
  if (isSparse(values)) return null
  const half = Math.floor(values.length / 2)
  return {
    low: medianOf(values.slice(0, half)),
    high: medianOf(values.slice(-half)),
  }
}

/** For each year, a tick at every member's value, over a band from the lower to the upper quartile. */
export function Strips({ series, years, shown, x, y, step }: StripsProps) {
  const reach = Math.min(0.015, step * 0.15)
  return years.map((year) => {
    const values = valuesOf(series, year)
    if (values.length === 0) return null
    const middle = middleHalfOf(values)
    const active = year === shown
    const left = (x(year) - reach) * 1000
    const width = reach * 2000
    return (
      <g key={year}>
        {middle ? (
          <rect
            x={left}
            y={y(middle.high) * 1000}
            width={width}
            height={(y(middle.low) - y(middle.high)) * 1000}
            className={active ? 'fill-chart-5' : 'fill-chart-5/50'}
          />
        ) : null}
        <path
          d={values.map((value) => `M${left},${y(value) * 1000}h${width}`).join('')}
          fill="none"
          className={active ? 'stroke-foreground/70' : 'stroke-chart-4'}
          // Without a band behind them, a few ticks need more weight to be seen.
          strokeWidth={middle ? 1 : 2}
          vectorEffect="non-scaling-stroke"
        />
      </g>
    )
  })
}

/** How to read the strips, under the plot. */
export function StripsNote({ series, years }: Years) {
  const sparse = years.some((year) => {
    const values = valuesOf(series, year)
    return values.length > 0 && isSparse(values)
  })
  return (
    <>
      <Trans>
        Liniuțele arată valorile statelor membre, iar cele egale se suprapun. Banda gri cuprinde jumătatea din mijloc.
      </Trans>{' '}
      {sparse ? <Trans>Banda lipsește când au date mai puțin de jumătate dintre state.</Trans> : null}
    </>
  )
}
