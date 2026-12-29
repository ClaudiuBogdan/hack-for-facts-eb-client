import { useId, useState } from 'react'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { ChevronDown } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { MEMBERS, type Observation, type Series } from '@/features/eurostat/model'
import { cn } from '@/lib/utils'
import { countryName, flagLabel, formatValue, type Metric } from '../labels'
import { HOME, percent, rankingOf, shortListOf } from './math'

type Props = {
  readonly series: Series
  readonly peer: string
  readonly year: number
  readonly metric: Metric
  readonly onPeer: (geo: string) => void
}

type Domain = { readonly low: number; readonly high: number }

/** Every member state beside the chart; stacked under it, a short list that opens to all. A row selects the peer. */
export function EuRanking({ series, peer, year, metric, onPeer }: Props) {
  const id = useId()
  const [expanded, setExpanded] = useState(false)
  const { ranked, missing, union, total } = rankingOf(series, year)
  // One reporting state is a value, not a ranking: no places and no bars.
  const rankable = total > 1
  const values = [...ranked.map((row) => row.point.value ?? 0), union.value ?? 0]
  const domain: Domain | null = rankable
    ? { low: Math.min(0, ...values), high: Math.max(0, ...values) }
    : null
  const flags = [
    ...new Set(
      [union, ...ranked.map((row) => row.point)]
        .filter((point) => point.value !== null && point.flag !== '')
        .map((point) => point.flag)
    ),
  ]
  const members = MEMBERS.length
  const shared = { peer, metric, domain, onPeer }

  // Hidden by CSS alone, so the server's markup is the same at every width.
  const shortList = shortListOf(ranked, peer)
  const folded = (geo: string) => !expanded && !shortList.has(geo)
  const missingFolded = missing.every((row) => folded(row.geo))

  return (
    <section aria-labelledby={`${id}-title`}>
      <div className="flex items-baseline justify-between gap-3">
        <h3 id={`${id}-title`} className="text-sm font-semibold">
          <Trans>Statele UE în {year}</Trans>
        </h3>
        <span className="text-xs tabular-nums text-muted-foreground">
          <Trans>
            {total} din {members} cu date
          </Trans>
        </span>
      </div>
      {total > 0 ? (
        <p className="mt-1 text-xs text-muted-foreground">
          {rankable ? (
            <Trans>Descrescător după valoare. Alege o țară pentru comparație.</Trans>
          ) : (
            <Trans>Un singur stat are date pentru {year}. Nu se poate stabili un clasament.</Trans>
          )}
        </p>
      ) : null}

      <ul className="mt-3 border-b pb-1">
        <RankItem {...shared} point={union} rank="" />
      </ul>
      {total > 0 ? (
        <div id={`${id}-members`}>
          <ul className="mt-1">
            {ranked.map((row, index) => {
              const previous = ranked[index - 1]
              return (
                <RankItem
                  key={row.geo}
                  {...shared}
                  point={row.point}
                  rank={!rankable ? '' : row.tied ? `=${row.rank}` : `${row.rank}`}
                  spoken={
                    !rankable
                      ? undefined
                      : row.tied
                        ? t`locul ${row.rank}, la egalitate`
                        : t`locul ${row.rank}`
                  }
                  // A dashed rule stands for the states left out between two rows of the short list.
                  className={
                    folded(row.geo)
                      ? 'max-lg:hidden'
                      : previous && folded(previous.geo)
                        ? 'max-lg:border-t max-lg:border-dashed'
                        : undefined
                  }
                />
              )
            })}
          </ul>
          {missing.length > 0 ? (
            <div className={cn('mt-2 border-t pt-2', missingFolded && 'max-lg:hidden')}>
              <p className="px-2 text-xs text-muted-foreground">
                {rankable ? (
                  <Trans>Fără valoare în {year}, în afara clasamentului</Trans>
                ) : (
                  <Trans>Fără valoare în {year}</Trans>
                )}
              </p>
              <ul className="mt-1">
                {missing.map((row) => (
                  <RankItem
                    key={row.geo}
                    {...shared}
                    point={row.point}
                    rank=""
                    className={folded(row.geo) ? 'max-lg:hidden' : undefined}
                  />
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      ) : (
        <p className="py-6 text-sm text-muted-foreground">
          <Trans>Niciun stat membru nu are valoare în {year}.</Trans>
        </p>
      )}

      {total > 0 ? (
        <Button
          type="button"
          variant="outline"
          className="mt-3 min-h-11 w-full lg:hidden"
          aria-expanded={expanded}
          aria-controls={`${id}-members`}
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? <Trans>Arată lista scurtă</Trans> : <Trans>Arată toate cele {members} de state</Trans>}
          <ChevronDown className={cn('size-4', expanded && 'rotate-180')} aria-hidden="true" />
        </Button>
      ) : null}

      {flags.length > 0 ? (
        <p className="mt-2 px-2 text-xs leading-relaxed text-muted-foreground">
          {flags.map((flag) => `${flag} = ${flagLabel(flag)}`).join(' · ')}
        </p>
      ) : null}
    </section>
  )
}

type ItemProps = {
  readonly point: Observation
  readonly rank: string
  readonly spoken?: string
  readonly peer: string
  readonly metric: Metric
  /** The scale all bars share, or null when there is no ranking to draw. */
  readonly domain: Domain | null
  readonly onPeer: (geo: string) => void
  readonly className?: string
}

function RankItem({ point, rank, spoken, peer, metric, domain, onPeer, className }: ItemProps) {
  const { geo, value, flag } = point
  const own = geo === HOME
  const selected = geo === peer
  const row = cn(
    // Each row is its own grid: every column but the bar has a fixed width, so the zero falls in the same place in all.
    'grid w-full grid-cols-[1.5rem_5.25rem_minmax(0,1fr)_3.75rem_0.875rem] items-center gap-x-2 rounded-sm px-2 py-1 text-left text-xs max-lg:min-h-9',
    own && 'bg-primary/10 font-semibold text-primary',
    selected && !own && 'bg-muted font-semibold'
  )
  const content = (
    <>
      <span className="text-right tabular-nums text-muted-foreground">
        <span aria-hidden="true">{rank}</span>
        {spoken ? <span className="sr-only">{spoken}, </span> : null}
      </span>
      <span className="truncate">{countryName(geo)}</span>
      {domain ? (
        <Bar
          value={value}
          domain={domain}
          tone={own ? 'bg-primary' : selected ? 'bg-chart-2' : 'bg-chart-5'}
        />
      ) : (
        <span aria-hidden="true" />
      )}
      {value === null ? (
        <span className="col-span-2 whitespace-nowrap text-right font-normal text-muted-foreground">
          <Trans>fără valoare</Trans>
        </span>
      ) : (
        <>
          <span className="whitespace-nowrap text-right tabular-nums">{formatValue(value, metric.id)}</span>
          <span className="font-normal text-muted-foreground">
            {flag !== '' ? (
              <>
                <span aria-hidden="true">{flag}</span>
                <span className="sr-only">, {flagLabel(flag)}</span>
              </>
            ) : null}
          </span>
        </>
      )}
    </>
  )
  return (
    <li className={className}>
      {own ? (
        <div className={row}>{content}</div>
      ) : (
        <button
          type="button"
          aria-pressed={selected}
          onClick={() => onPeer(geo)}
          className={cn(
            row,
            'hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
          )}
        >
          {content}
        </button>
      )}
    </li>
  )
}

/** A bar from the shared zero: negatives to its left, positives to its right. No value draws no bar. */
function Bar({
  value,
  domain,
  tone,
}: {
  readonly value: number | null
  readonly domain: Domain
  readonly tone: string
}) {
  const span = domain.high - domain.low || 1
  const zero = -domain.low / span
  return (
    <span className="relative block h-3" aria-hidden="true">
      {value !== null && value !== 0 ? (
        <span
          className={cn('absolute inset-y-0.5', tone)}
          style={{
            left: percent(value < 0 ? zero + value / span : zero),
            width: percent(Math.abs(value) / span),
          }}
        />
      ) : null}
      <span className="absolute -inset-y-1 border-l border-foreground/40" style={{ left: percent(zero) }} />
    </span>
  )
}
