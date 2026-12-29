import { Trans } from '@lingui/react/macro'
import { EU, type Series } from '@/features/eurostat/model'
import { cn } from '@/lib/utils'
import { HOME, percent, rankingOf } from '../chart/math'
import { countryName, flagLabel, formatValue, type Metric } from '../labels'
import { spread, type Scale } from './scale'

type Props = {
  readonly series: Series
  readonly peer: string
  readonly year: number
  readonly metric: Metric
  readonly scale: Scale
  /** The scale fits only Romania and the peer: the others are an even list, with no mark on it. */
  readonly pairOnly: boolean
  readonly traced: string | null
  readonly onTrace: (geo: string | null) => void
  readonly onPeer: (geo: string) => void
}

/** One 18px label in the 35rem rail. All 28 fit with room left to stay near their values. */
const LABEL = 18 / 560
const EVEN = 19 / 560

/** The year's values on the plot's own scale. Each dot is at its value; a leader takes it to a label that has room. */
export function Rail({ series, peer, year, metric, scale, pairOnly, traced, onTrace, onPeer }: Props) {
  const { ranked, union, total } = rankingOf(series, year)
  const states = ranked.map(({ geo, point, rank, tied }) => ({
    geo,
    point,
    // One reporting state is a value, not a ranking.
    rank: total < 2 ? '' : tied ? `=${rank}` : `${rank}`,
  }))
  const rows = [...states, ...(union.value === null ? [] : [{ geo: EU, point: union, rank: '' }])].sort(
    (a, b) => (b.point.value ?? 0) - (a.point.value ?? 0)
  )
  const heights = rows.map(({ point }) => scale.y(point.value ?? 0))
  const labels = pairOnly ? rows.map((_, index) => (index + 0.5) * EVEN) : spread(heights, LABEL)
  const marks = rows.flatMap(({ geo }, index) => {
    const compared = geo === HOME || geo === peer
    return pairOnly && !compared ? [] : [{ geo, compared, from: heights[index] ?? 0, to: labels[index] ?? 0 }]
  })

  if (rows.length === 0) {
    return (
      <p className="pl-10 pt-6 text-sm text-muted-foreground">
        <Trans>Niciun stat membru nu are valoare în {year}.</Trans>
      </p>
    )
  }

  return (
    <div className="relative h-full border-l">
      <svg
        viewBox="0 0 100 1000"
        preserveAspectRatio="none"
        className="absolute inset-y-0 left-0 h-full w-10 overflow-visible"
        aria-hidden="true"
      >
        {marks.map(({ geo, compared, from, to }) => (
          <polyline
            key={geo}
            points={`0,${from * 1000} 20,${from * 1000} 85,${to * 1000} 100,${to * 1000}`}
            fill="none"
            className={
              geo === HOME
                ? 'stroke-primary'
                : geo === peer
                  ? 'stroke-chart-2'
                  : geo === traced
                    ? 'stroke-foreground'
                    : 'stroke-chart-5'
            }
            strokeWidth={compared || geo === traced ? 2 : 1}
            vectorEffect="non-scaling-stroke"
          />
        ))}
      </svg>

      {marks.map(({ geo, from }) => (
        <span
          key={geo}
          className={cn(
            'absolute left-0 -translate-x-1/2 -translate-y-1/2 rounded-full',
            geo === HOME
              ? 'z-10 size-2.5 bg-primary'
              : geo === peer
                ? 'size-2.5 bg-chart-2'
                : 'size-1 bg-chart-4'
          )}
          style={{ top: percent(from) }}
          aria-hidden="true"
        />
      ))}

      <ul onPointerLeave={() => onTrace(null)}>
        {rows.map(({ geo, point, rank }, index) => {
          const own = geo === HOME
          const selected = geo === peer
          const className = cn(
            'grid w-full grid-cols-[1.5rem_minmax(0,1fr)_auto_1rem] items-baseline gap-x-1.5 rounded-sm pl-1 text-left text-xs leading-[18px]',
            own && 'bg-primary font-semibold text-primary-foreground',
            selected && 'bg-muted font-semibold',
            geo === EU && 'font-semibold'
          )
          const content = (
            <>
              <span className={cn('text-right tabular-nums', !own && 'text-muted-foreground')}>{rank}</span>
              <span className="truncate">{countryName(geo)}</span>
              <span className="tabular-nums">{formatValue(point.value, metric.id)}</span>
              <span className={cn('text-[11px] font-normal', !own && 'text-muted-foreground')}>
                <span aria-hidden="true">{point.flag}</span>
                {point.flag ? <span className="sr-only">, {flagLabel(point.flag)}</span> : null}
              </span>
            </>
          )
          return (
            <li
              key={geo}
              className="absolute left-10 right-0 -translate-y-1/2"
              style={{ top: percent(labels[index] ?? 0) }}
            >
              {own ? (
                <div className={className}>{content}</div>
              ) : (
                <button
                  type="button"
                  aria-pressed={selected}
                  onClick={() => onPeer(geo)}
                  onPointerEnter={() => onTrace(geo)}
                  onFocus={() => onTrace(geo)}
                  onBlur={() => onTrace(null)}
                  className={cn(
                    className,
                    'hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring'
                  )}
                >
                  {content}
                </button>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
