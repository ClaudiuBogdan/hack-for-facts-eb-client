import { Trans } from '@lingui/react/macro'
import { EU, MEMBERS, type Observation, type Series } from '@/features/eurostat/model'
import { cn } from '@/lib/utils'
import { HOME, rankingOf } from '../chart/math'
import { countryName, flagLabel, formatValue, type Metric } from '../labels'
import { Whole } from './whole'

type Props = {
  readonly series: Series
  readonly peer: string
  readonly year: number
  readonly metric: Metric
  readonly onPeer: (geo: string) => void
}

type RowData = {
  readonly geo: string
  readonly point: Observation
  readonly rank: string
}

/** Every state in the year's order, with the Union at its own value. The states without one close the list. */
export function CountryList({ series, peer, year, metric, onPeer }: Props) {
  const { ranked, missing, union, total } = rankingOf(series, year)
  const members = MEMBERS.length
  const unionRow: RowData = { geo: EU, point: union, rank: '' }
  const states = ranked.map(({ geo, point, rank, tied }): RowData => ({
    geo,
    point,
    // One reporting state is a value, not a ranking.
    rank: total < 2 ? '' : tied ? `=${rank}` : `${rank}`,
  }))
  const withValue = union.value === null ? states : [...states, unionRow]
  const rows: readonly RowData[] = [
    ...[...withValue].sort((a, b) => (b.point.value ?? 0) - (a.point.value ?? 0)),
    ...(union.value === null ? [unionRow] : []),
    ...missing.map(({ geo, point }) => ({ geo, point, rank: '' })),
  ]

  return (
    <section aria-labelledby="eurostat-list" className="@container/list w-full min-w-0">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="eurostat-list" className="text-sm font-semibold tabular-nums">
          <Trans>Statele UE în {year}</Trans>{' '}
          <span className="font-normal text-muted-foreground">
            · <Whole>{metric.unit}</Whole>
          </span>
        </h2>
        <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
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
        )}
      </p>
      <ul className="mt-3 gap-x-10 @xl/list:columns-2 @4xl/list:columns-3">
        {rows.map((row) => (
          <Row key={row.geo} {...row} metric={metric} selected={row.geo === peer} onPeer={onPeer} />
        ))}
      </ul>
    </section>
  )
}

type RowProps = RowData & {
  readonly metric: Metric
  readonly selected: boolean
  readonly onPeer: (geo: string) => void
}

function Row({ geo, point, rank, metric, selected, onPeer }: RowProps) {
  const own = geo === HOME
  const className = cn(
    'grid min-h-11 w-full grid-cols-[1.75rem_minmax(0,1fr)_auto] items-center gap-x-3 rounded-sm px-2 text-left text-sm @xl/list:min-h-9',
    own && 'bg-primary/7 font-semibold text-primary',
    selected && 'bg-muted font-semibold',
    geo === EU && 'font-semibold'
  )
  const content = (
    <>
      <span className="text-right text-xs font-normal tabular-nums text-muted-foreground">{rank}</span>
      <span className="truncate">{countryName(geo)}</span>
      {point.value === null ? (
        <span className="text-xs font-normal text-muted-foreground">
          <Trans>fără valoare</Trans>
        </span>
      ) : (
        <span className="tabular-nums">
          {formatValue(point.value, metric.id)}
          {point.flag ? (
            <span className="text-xs font-normal text-muted-foreground">
              <span aria-hidden="true"> {point.flag}</span>
              <span className="sr-only">, {flagLabel(point.flag)}</span>
            </span>
          ) : null}
        </span>
      )}
    </>
  )
  return (
    <li className="break-inside-avoid">
      {own ? (
        <div className={className}>{content}</div>
      ) : (
        <button
          type="button"
          aria-pressed={selected}
          onClick={() => onPeer(geo)}
          className={cn(
            className,
            'hover:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring'
          )}
        >
          {content}
        </button>
      )}
    </li>
  )
}
