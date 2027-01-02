import { Trans } from '@lingui/react/macro'
import { EU, MEMBERS, getPlaces, getPoint, homeOf, type Comparable, type Observation } from '@/features/eurostat/model'
import { cn } from '@/lib/utils'
import { rankingOf } from '../chart/math'
import { flagLabel, type Measure } from '../labels'
import { UnitSuffix } from './whole'

type Props = {
  readonly series: Comparable
  readonly peer: string
  readonly year: number
  readonly metric: Measure
  readonly onPeer: (geo: string) => void
}

type RowData = {
  readonly geo: string
  readonly point: Observation
  readonly rank: string
}

/**
 * Every state in the year's order, with the Union at its own value, and a country from outside it when it is one of the
 * two compared. Those without a value close the list. Only the states have a rank.
 */
export function CountryList({ series, peer, year, metric, onPeer }: Props) {
  const home = homeOf(series)
  const published = getPlaces(series)
  const { ranked, missing, total } = rankingOf(series, year)
  const members = MEMBERS.length
  const period = metric.periodName(year)
  const states = ranked.map(({ geo, point, rank, tied }): RowData => ({
    geo,
    point,
    // One reporting state is a value, not a ranking.
    rank: total < 2 ? '' : tied ? `=${rank}` : `${rank}`,
  }))
  const unranked = [...new Set([EU, home, peer])]
    .filter((geo) => published.has(geo) && !MEMBERS.includes(geo))
    .map((geo): RowData => ({ geo, point: getPoint(series, geo, year), rank: '' }))
  const rows: readonly RowData[] = [
    ...[...states, ...unranked.filter(({ point }) => point.value !== null)].sort(
      (a, b) => (b.point.value ?? 0) - (a.point.value ?? 0)
    ),
    ...unranked.filter(({ point }) => point.value === null),
    ...missing.map(({ geo, point }) => ({ geo, point, rank: '' })),
  ]

  return (
    <section aria-labelledby="eurostat-list" className="@container/list w-full min-w-0">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="eurostat-list" className="text-sm font-semibold tabular-nums">
          <Trans>Statele UE în {period}</Trans>
          <span className="font-normal text-muted-foreground">
            <UnitSuffix unit={metric.unit} />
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
          <Trans>Niciun stat membru nu are valoare în {period}.</Trans>
        ) : total === 1 ? (
          <Trans>Un singur stat are date pentru {period}. Nu se poate stabili un clasament.</Trans>
        ) : (
          <Trans>Descrescător după valoare. Alege o țară pentru comparație.</Trans>
        )}
      </p>
      <ul className="mt-3 gap-x-10 @xl/list:columns-2 @4xl/list:columns-3">
        {rows.map((row) => (
          <Row
            key={row.geo}
            {...row}
            metric={metric}
            own={row.geo === home}
            selected={row.geo === peer}
            // A state without a series has nothing to be compared with.
            onPeer={row.geo !== home && published.has(row.geo) ? onPeer : undefined}
          />
        ))}
      </ul>
    </section>
  )
}

type RowProps = RowData & {
  readonly metric: Measure
  readonly own: boolean
  readonly selected: boolean
  /** Undefined where the place cannot be chosen. */
  readonly onPeer: ((geo: string) => void) | undefined
}

function Row({ geo, point, rank, metric, own, selected, onPeer }: RowProps) {
  const className = cn(
    'grid min-h-11 w-full grid-cols-[1.75rem_minmax(0,1fr)_auto] items-center gap-x-3 rounded-sm px-2 text-left text-sm @xl/list:min-h-9',
    own && 'bg-primary/7 font-semibold text-primary',
    selected && 'bg-muted font-semibold',
    geo === EU && 'font-semibold'
  )
  const content = (
    <>
      <span className="text-right text-xs font-normal tabular-nums text-muted-foreground">{rank}</span>
      <span className="truncate">{metric.placeName(geo)}</span>
      {point.value === null ? (
        <span className="text-xs font-normal text-muted-foreground">
          <Trans>fără valoare</Trans>
        </span>
      ) : (
        <span className="tabular-nums">
          {metric.format(point.value)}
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
      {onPeer === undefined ? (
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
