import { useState } from 'react'
import { Trans } from '@lingui/react/macro'
import { ChevronDown } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { EU, MEMBERS, getPoint, type Observation, type Series } from '@/features/eurostat/model'
import { cn } from '@/lib/utils'
import { HOME, percent, rankingOf, shortListOf } from '../chart/math'
import { countryName, flagLabel, formatValue, type Metric } from '../labels'
import { scaleOf } from './scale'
import { Whole } from './whole'

type Props = {
  readonly series: Series
  readonly peer: string
  readonly year: number
  readonly metric: Metric
  readonly onPeer: (geo: string) => void
}

/** The columns of a row, shared with the axis above them. */
const COLUMNS = 'grid w-full grid-cols-[1.75rem_6rem_minmax(0,1fr)_4.75rem] gap-x-2 pr-1'

/** Where the axis starts, ends and crosses zero, as fractions of the track. */
type Axis = { readonly start: number; readonly end: number; readonly zero: number | null }

/**
 * The ranking on a narrow page: every state a dot on one shared axis, with the peer's value as a line through all.
 * The axis spans every year, so a dot moves only when its value does.
 */
export function CountryList({ series, peer, year, metric, onPeer }: Props) {
  const [expanded, setExpanded] = useState(false)
  const { ranked, missing, union, total } = rankingOf(series, year)
  const scale = scaleOf(series.observations)
  const place = (value: number) => 1 - scale.y(value)
  const along = (point: Observation) => (point.value === null ? null : place(point.value))
  const low = scale.ticks[0]
  const high = scale.ticks[scale.ticks.length - 1]
  // At an end of the axis, zero is already printed there.
  const crossesZero = low < 0 && high > 0
  const axis: Axis = { start: place(low), end: place(high), zero: crossesZero ? place(0) : null }
  const shortList = shortListOf(ranked, peer)
  const rows = ranked.filter(({ geo }) => expanded || shortList.has(geo))
  const members = MEMBERS.length
  const absent = missing.map(({ geo }) => countryName(geo)).join(', ')
  const reference = along(getPoint(series, peer, year))
  const peerName = countryName(peer)
  const shared = { metric, peer, reference, axis, onPeer }

  return (
    <section aria-labelledby="eurostat-list">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="eurostat-list" className="text-lg font-semibold">
          <Trans>Statele UE în {year}</Trans>
        </h2>
        <span className="text-xs tabular-nums text-muted-foreground">
          <Trans>
            {total} din {members} cu date
          </Trans>
        </span>
      </div>
      <p className="mt-1 text-xs text-muted-foreground">
        {total === 0 ? (
          <Trans>Niciun stat membru nu are valoare în {year}.</Trans>
        ) : total === 1 ? (
          <Trans>Un singur stat are date pentru {year}. Nu se poate stabili un clasament.</Trans>
        ) : (
          <Trans>Descrescător după valoare. Alege o țară pentru comparație.</Trans>
        )}{' '}
        {reference === null ? null : (
          <Trans>
            Linia verticală continuă este <Whole>{peerName}</Whole>.
          </Trans>
        )}{' '}
        {crossesZero ? <Trans>Linia punctată este zero.</Trans> : null}{' '}
        <Trans>Scara este aceeași în toți anii.</Trans>
      </p>

      <div className={cn(COLUMNS, 'mt-3')} aria-hidden="true">
        <div className="relative col-start-3 h-5 text-xs tabular-nums text-muted-foreground">
          {(crossesZero ? [low, 0, high] : [low, high]).map((tick) => (
            <span
              key={tick}
              className="absolute top-0 -translate-x-1/2 whitespace-nowrap"
              style={{ left: percent(place(tick)) }}
            >
              {tick === 0 ? '0' : formatValue(tick, metric.id)}
            </span>
          ))}
        </div>
      </div>
      <ul>
        <Row {...shared} geo={EU} point={union} at={along(union)} rank="" />
        {rows.map(({ geo, point, rank, tied }, index) => {
          const previous = rows[index - 1]
          return (
            <Row
              key={geo}
              {...shared}
              geo={geo}
              point={point}
              at={along(point)}
              rank={total < 2 ? '' : tied ? `=${rank}` : `${rank}`}
              // A dashed rule stands for the states left out between two rows.
              skipped={
                previous !== undefined &&
                ranked.indexOf(previous) !== ranked.findIndex((row) => row.geo === geo) - 1
              }
            />
          )
        })}
      </ul>

      {ranked.length > rows.length || expanded ? (
        <Button
          type="button"
          variant="outline"
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
          className="mt-3 h-11 w-full"
        >
          {expanded ? <Trans>Arată lista scurtă</Trans> : <Trans>Arată toate statele</Trans>}
          <ChevronDown className={cn('size-4', expanded && 'rotate-180')} aria-hidden="true" />
        </Button>
      ) : null}
      {total > 1 && absent ? (
        <p className="mt-3 text-xs text-muted-foreground">
          <Trans>
            În {year} lipsesc date pentru {absent}.
          </Trans>
        </p>
      ) : null}
    </section>
  )
}

type RowProps = {
  readonly geo: string
  readonly point: Observation
  readonly at: number | null
  readonly reference: number | null
  readonly axis: Axis
  readonly rank: string
  readonly metric: Metric
  readonly peer: string
  readonly skipped?: boolean
  readonly onPeer: (geo: string) => void
}

function Row({ geo, point, at, reference, axis, rank, metric, peer, skipped = false, onPeer }: RowProps) {
  const own = geo === HOME
  const selected = geo === peer
  const className = cn(
    COLUMNS,
    'min-h-11 items-center text-left text-sm',
    own && 'font-semibold text-primary',
    selected && 'bg-muted font-semibold'
  )
  const content = (
    <>
      <span className="text-right text-xs font-normal tabular-nums text-muted-foreground">{rank}</span>
      <span className="truncate">{countryName(geo)}</span>
      <span className="relative h-11" aria-hidden="true">
        <span
          className="absolute top-1/2 border-t"
          style={{ left: percent(axis.start), width: percent(axis.end - axis.start) }}
        />
        {axis.zero === null ? null : (
          <span
            className="absolute inset-y-0 border-l border-dashed border-foreground/40"
            style={{ left: percent(axis.zero) }}
          />
        )}
        {reference === null ? null : (
          <span
            className="absolute inset-y-0 border-l border-foreground/40"
            style={{ left: percent(reference) }}
          />
        )}
        {own && at !== null && reference !== null ? (
          <span
            className="absolute top-1/2 h-1 -translate-y-1/2 bg-primary"
            style={{ left: percent(Math.min(at, reference)), width: percent(Math.abs(at - reference)) }}
          />
        ) : null}
        {at === null ? null : (
          <span
            className={cn(
              'absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full',
              own ? 'size-3.5 bg-primary' : selected ? 'size-3 bg-chart-2' : 'size-2 bg-chart-3'
            )}
            style={{ left: percent(at) }}
          />
        )}
      </span>
      <span className="min-w-14 text-right tabular-nums">
        {point.value === null ? (
          <span className="text-xs font-normal text-muted-foreground">
            <Trans>fără valoare</Trans>
          </span>
        ) : (
          formatValue(point.value, metric.id)
        )}
        {point.value !== null && point.flag ? (
          <span className="text-xs font-normal text-muted-foreground">
            <span aria-hidden="true"> {point.flag}</span>
            <span className="sr-only">, {flagLabel(point.flag)}</span>
          </span>
        ) : null}
      </span>
    </>
  )
  return (
    <li className={skipped ? 'border-t border-dashed border-foreground/40' : undefined}>
      {own ? (
        <div className={className}>{content}</div>
      ) : (
        <button
          type="button"
          aria-pressed={selected}
          onClick={() => onPeer(geo)}
          className={cn(className, 'hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring')}
        >
          {content}
        </button>
      )}
    </li>
  )
}
