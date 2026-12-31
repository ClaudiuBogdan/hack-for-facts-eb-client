import type { Ref } from 'react'
import { plural, t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { ChevronDown } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  EU,
  MEMBERS,
  getPoint,
  latestCommonYear,
  type MetricId,
  type Observation,
  type Series,
} from '@/features/eurostat/model'
import { cn } from '@/lib/utils'
import { HOME, differenceOf, hasOtherDefinition, rankingOf } from '../chart/math'
import { countryName, flagLabel, formatValue, metricGroups, metricList, type Metric } from '../labels'
import { gapText } from './scale'
import { Picker } from './view'
import { Whole } from './whole'

export function MetricTitle({
  metric,
  onSelect,
}: {
  readonly metric: Metric
  readonly onSelect: (id: MetricId) => void
}) {
  return (
    <Picker
      label={t`Schimbă indicatorul`}
      value={metric.id}
      onChange={(value) => {
        const picked = metricList().find(({ id }) => id === value)
        if (picked) onSelect(picked.id)
      }}
      className="w-fit"
      face={
        <div className="flex min-h-11 items-center gap-2 group-hover:text-primary">
          <h1 className="min-w-0 text-balance text-xl font-bold leading-tight tracking-tight @3xl/comparison:text-2xl">
            {metric.title}
          </h1>
          <ChevronDown className="size-5 shrink-0 text-primary" aria-hidden="true" />
        </div>
      }
    >
      {metricGroups().map((group) => (
        <optgroup key={group.label} label={group.label}>
          {group.metrics.map(({ id, title }) => (
            <option key={id} value={id}>
              {title}
            </option>
          ))}
        </optgroup>
      ))}
    </Picker>
  )
}

export type ComparisonProps = {
  readonly series: Series
  readonly peer: string
  readonly year: number
  readonly metric: Metric
}

type Balance = 'deficit' | 'surplus' | 'even'

/** What the sign of a public balance means, using the same signed value as the ranking. */
function balanceOf(value: number | null, id: MetricId): Balance | null {
  if (id !== 'B9' || value === null) return null
  if (value === 0) return 'even'
  return value < 0 ? 'deficit' : 'surplus'
}

function balanceLabel(balance: Balance): string {
  if (balance === 'deficit') return t`deficit`
  return balance === 'surplus' ? t`excedent` : t`echilibru`
}

/** Romania against the peer in one sentence. Two deficits are compared by size: „sub" would read as a smaller one. */
export function Comparison({ series, peer, year, metric }: ComparisonProps) {
  const difference = differenceOf(series, peer, year)
  if (difference === null) return <Trans>Date insuficiente pentru comparație.</Trans>

  const peerName = countryName(peer)
  if (difference === 0) {
    return (
      <Trans>
        Aceeași valoare ca <Whole>{peerName}</Whole>.
      </Trans>
    )
  }

  const gap = gapText(difference, metric.id)
  const above = difference > 0
  const own = balanceOf(getPoint(series, HOME, year).value, metric.id)
  const peerBalance = balanceOf(getPoint(series, peer, year).value, metric.id)
  if (own === 'deficit' && peerBalance === 'deficit') {
    return above ? (
      <Trans>
        Deficit mai mic cu {gap} decât în <Whole>{peerName}</Whole>.
      </Trans>
    ) : (
      <Trans>
        Deficit mai mare cu {gap} decât în <Whole>{peerName}</Whole>.
      </Trans>
    )
  }
  if (own === 'surplus' && peerBalance === 'surplus') {
    return above ? (
      <Trans>
        Excedent mai mare cu {gap} decât în <Whole>{peerName}</Whole>.
      </Trans>
    ) : (
      <Trans>
        Excedent mai mic cu {gap} decât în <Whole>{peerName}</Whole>.
      </Trans>
    )
  }
  if (own !== null) {
    return above ? (
      <Trans>
        Sold cu {gap} peste cel din <Whole>{peerName}</Whole>.
      </Trans>
    ) : (
      <Trans>
        Sold cu {gap} sub cel din <Whole>{peerName}</Whole>.
      </Trans>
    )
  }
  return above ? (
    <Trans>
      Cu {gap} peste <Whole>{peerName}</Whole>.
    </Trans>
  ) : (
    <Trans>
      Cu {gap} sub <Whole>{peerName}</Whole>.
    </Trans>
  )
}

/** One place and its value, with what qualifies the value: the sense of a balance and Eurostat's flags. */
function Figure({ point, metric }: { readonly point: Observation; readonly metric: Metric }) {
  const { geo, value, flag } = point
  const own = geo === HOME
  const balance = balanceOf(value, metric.id)
  const note = [balance ? balanceLabel(balance) : '', value === null ? '' : flagLabel(flag)]
    .filter(Boolean)
    .join(' · ')
  return (
    <div className={own ? 'text-primary' : undefined}>
      <p className="flex items-center gap-1 text-sm font-semibold leading-5">
        <span
          className={cn(
            'truncate',
            !own && 'underline decoration-foreground/30 underline-offset-4 group-hover:decoration-primary'
          )}
        >
          {countryName(geo)}
        </span>
        {own ? null : <ChevronDown className="size-4 shrink-0 text-primary" aria-hidden="true" />}
      </p>
      <p className="mt-0.5 flex flex-wrap items-baseline gap-x-2 tabular-nums">
        {value === null ? (
          <span className="text-lg font-medium leading-9 text-muted-foreground">
            <Trans>Fără valoare</Trans>
          </span>
        ) : (
          <span className="whitespace-nowrap text-3xl font-bold leading-9 tracking-tight @3xl/comparison:text-4xl @3xl/comparison:leading-10">
            {formatValue(value, metric.id)}
          </span>
        )}
        {note ? <span className="text-xs text-muted-foreground">{note}</span> : null}
      </p>
    </div>
  )
}

type AnswerProps = ComparisonProps & {
  readonly ref?: Ref<HTMLDivElement>
  /** False while the pointer only passes over the years: nothing is announced then. */
  readonly settled: boolean
  readonly onPeer: (geo: string) => void
  readonly onYear: (year: number) => void
  readonly onRank: () => void
}

/** The year in two figures and one sentence. The peer's figure is also where the peer is chosen. */
export function Answer({ ref, series, peer, year, metric, settled, onPeer, onYear, onRank }: AnswerProps) {
  const { ranked, total } = rankingOf(series, year)
  const place = ranked.find(({ geo }) => geo === HOME)
  const rank = place?.rank
  // The states without data are left out of the count, and the line says so.
  const field =
    total === MEMBERS.length
      ? t`${total} în UE`
      : plural(total, {
          one: '# stat UE cu date',
          few: '# state UE cu date',
          other: '# de state UE cu date',
        })
  // Romania and the peer carry this flag beside their figures; the other states only count in the rank.
  const mixesDefinitions = ranked.some(
    ({ geo, point }) => geo !== HOME && geo !== peer && hasOtherDefinition(point)
  )
  const commonYear = latestCommonYear(series, peer)
  const offersCommonYear =
    differenceOf(series, peer, year) === null && differenceOf(series, peer, commonYear) !== null
  const states = MEMBERS.filter((geo) => geo !== HOME)
    .map((geo) => ({ geo, name: countryName(geo) }))
    .sort((a, b) => a.name.localeCompare(b.name, 'ro'))

  return (
    <div
      ref={ref}
      data-answer=""
      tabIndex={-1}
      aria-live={settled ? 'polite' : 'off'}
      className="mt-2 focus:outline-none @3xl/comparison:mt-3 @3xl/comparison:flex @3xl/comparison:items-end @3xl/comparison:gap-x-8"
    >
      <div className="grid grid-cols-2 gap-x-4 @3xl/comparison:flex @3xl/comparison:shrink-0 @3xl/comparison:gap-x-8">
        <Figure point={getPoint(series, HOME, year)} metric={metric} />
        <Picker
          label={t`Compară cu o țară sau cu UE-27`}
          value={peer}
          onChange={onPeer}
          face={<Figure point={getPoint(series, peer, year)} metric={metric} />}
        >
          <option value={EU}>{countryName(EU)}</option>
          {states.map(({ geo, name }) => (
            <option key={geo} value={geo}>
              {name}
            </option>
          ))}
        </Picker>
      </div>

      <div className="mt-1.5 min-w-0 @3xl/comparison:mb-1 @3xl/comparison:mt-0 @3xl/comparison:border-l @3xl/comparison:pl-8">
        <p className="text-pretty text-sm font-medium leading-snug tabular-nums @3xl/comparison:text-base">
          <Comparison series={series} peer={peer} year={year} metric={metric} />
        </p>
        <p className="mt-0.5 text-xs leading-5 tabular-nums text-muted-foreground @3xl/comparison:text-sm">
          <span className="font-semibold text-foreground">{year}</span> · <Whole>{metric.unit}</Whole>
          {place && total > 1 ? (
            <>
              {' · '}
              <button
                type="button"
                onClick={onRank}
                // The invisible edge makes the line a full touch target without making it taller.
                className="relative rounded-sm underline decoration-foreground/30 underline-offset-4 after:absolute after:-inset-y-3 after:inset-x-0 hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                {place.tied ? (
                  <Trans>
                    Locul {rank} din {field}, la egalitate
                  </Trans>
                ) : (
                  <Trans>
                    Locul {rank} din {field}
                  </Trans>
                )}
              </button>
              {mixesDefinitions ? (
                <>
                  {' · '}
                  <Trans>unele definiții diferă</Trans>
                </>
              ) : null}
            </>
          ) : null}
        </p>
        {offersCommonYear ? (
          <Button
            type="button"
            variant="link"
            className="h-11 px-0 underline @3xl/comparison:h-9"
            onClick={(event) => {
              // The button leaves once used; the focus stays at the figures it changed.
              event.currentTarget.closest<HTMLElement>('[data-answer]')?.focus({ preventScroll: true })
              onYear(commonYear)
            }}
          >
            <Trans>Compară în {commonYear}</Trans>
          </Button>
        ) : null}
      </div>
    </div>
  )
}
