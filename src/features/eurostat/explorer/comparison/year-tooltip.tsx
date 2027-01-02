import type { CSSProperties } from 'react'
import { Trans } from '@lingui/react/macro'
import { getPoint, homeOf, type Comparable, type Observation } from '@/features/eurostat/model'
import { cn } from '@/lib/utils'
import { differenceOf, percent } from '../chart/math'
import { flagLabel, type Measure } from '../labels'

type Props = {
  readonly series: Comparable
  readonly peer: string
  readonly metric: Measure
  /** The year under the pointer. */
  readonly year: number
  readonly x: (year: number) => number
  readonly y: (value: number) => number
}

/**
 * The year under the pointer, beside its guide and level with its values. It opens towards the middle of the plot, so it
 * never covers its own points or the margin's labels. A plot too narrow for that has it above. Shifting it by the same
 * fraction as its anchor keeps it between the edges. Screen readers have the slider's own text.
 */
export function YearTooltip({ series, peer, metric, year, x, y }: Props) {
  const home = homeOf(series)
  const points = [getPoint(series, home, year), getPoint(series, peer, year)]
  const levels = points.flatMap(({ value }) => (value === null ? [] : [y(value)]))
  const level = levels.length === 0 ? 0.5 : levels.reduce((sum, item) => sum + item, 0) / levels.length
  const across = x(year)
  const difference = differenceOf(series, peer, year)
  const place = {
    left: percent(across),
    '--shift': percent(-across),
    '--level': percent(level),
    '--lift': percent(-level),
  } as CSSProperties

  return (
    <div
      style={place}
      className={cn(
        'pointer-events-none absolute bottom-full z-10 mb-1 w-max min-w-40 max-w-48 translate-x-(--shift) rounded-md border bg-popover px-2.5 py-2 text-xs text-popover-foreground shadow-md',
        '@md/plot:bottom-auto @md/plot:top-(--level) @md/plot:mb-0 @md/plot:max-w-52 @md/plot:translate-y-(--lift)',
        across > 0.5 ? '@md/plot:-translate-x-[calc(100%+1rem)]' : '@md/plot:translate-x-4'
      )}
      aria-hidden="true"
    >
      <p className="flex items-baseline justify-between gap-3">
        <span className="font-semibold tabular-nums">{metric.periodName(year)}</span>
        <span className="text-right text-[11px] text-muted-foreground">{metric.unit}</span>
      </p>
      <div className="mt-1.5 space-y-1">
        {points.map((point) => (
          <Row key={point.geo} point={point} own={point.geo === home} metric={metric} />
        ))}
      </div>
      {difference === null ? null : (
        <p className="mt-1.5 flex items-baseline justify-between gap-3 border-t pt-1.5 text-muted-foreground">
          <Trans>Diferență</Trans>
          <span className="whitespace-nowrap tabular-nums">
            {metric.signedGap(difference)} {metric.gapUnit}
          </span>
        </p>
      )}
    </div>
  )
}

type RowProps = { readonly point: Observation; readonly own: boolean; readonly metric: Measure }

/** The marker is the line's own dot: filled for the home place, hollow for the peer. */
function Row({ point, own, metric }: RowProps) {
  const { geo, value, flag } = point
  return (
    <div>
      <p className="flex items-baseline gap-1.5">
        <span
          className={cn(
            'size-2 shrink-0 rounded-full border-2',
            own ? 'border-primary bg-primary' : 'border-chart-2 bg-background'
          )}
        />
        <span>{metric.placeName(geo)}</span>
        {value === null ? (
          <span className="ml-auto whitespace-nowrap pl-1.5 text-muted-foreground">
            <Trans>fără valoare</Trans>
          </span>
        ) : (
          <span className="ml-auto whitespace-nowrap pl-1.5 font-semibold tabular-nums">{metric.format(value)}</span>
        )}
      </p>
      {value !== null && flag ? (
        <p className="pl-3.5 text-[11px] leading-4 text-muted-foreground">{flagLabel(flag)}</p>
      ) : null}
    </div>
  )
}
