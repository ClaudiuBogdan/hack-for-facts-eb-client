import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { Button } from '@/components/ui/button'
import { getPoint, latestCommonYear, type Series } from '@/features/eurostat/model'
import { cn } from '@/lib/utils'
import { countryName, flagLabel, formatValue, type Metric } from '../labels'
import { HOME, differenceOf, differenceUnit, differenceUnitShort, rankingOf, signedNumber } from './math'
import { EuRanking } from './ranking'
import { Trend } from './trend'

type Props = {
  readonly series: Series
  readonly peer: string
  readonly year: number
  readonly metric: Metric
  readonly onYear: (year: number) => void
  readonly onPeer: (geo: string) => void
}

/** Romania against one peer: the selected year's figures, the annual lines and the place among the EU states. */
export function Comparison({ series, peer, year, metric, onYear, onPeer }: Props) {
  return (
    <div className="grid gap-x-10 gap-y-10 lg:grid-cols-[minmax(0,1fr)_21rem]">
      <div className="min-w-0 space-y-8">
        <Summary series={series} peer={peer} year={year} metric={metric} onYear={onYear} />
        <Trend series={series} peer={peer} year={year} metric={metric} onYear={onYear} />
      </div>
      <div className="min-w-0 lg:border-l lg:pl-6">
        <EuRanking series={series} peer={peer} year={year} metric={metric} onPeer={onPeer} />
      </div>
    </div>
  )
}

function Summary({ series, peer, year, metric, onYear }: Omit<Props, 'onPeer'>) {
  const difference = differenceOf(series, peer, year)
  const { ranked, total } = rankingOf(series, year)
  const place = ranked.find((row) => row.geo === HOME)
  const peerName = countryName(peer)
  // `latestCommonYear` falls back to the latest year when the two share none, so both values are checked here.
  const commonYear = latestCommonYear(series, peer)
  const offersCommonYear = difference === null && differenceOf(series, peer, commonYear) !== null

  // One reporting state is not a ranking: no place is given.
  const placeText =
    total < 2
      ? undefined
      : !place
        ? t`În afara clasamentului UE`
        : place.tied
          ? t`Locul ${place.rank} din ${total}, la egalitate`
          : t`Locul ${place.rank} din ${total} în UE`
  const direction =
    difference === null
      ? t`Lipsește cel puțin o valoare`
      : difference === 0
        ? t`Valori egale`
        : difference > 0
          ? t`Peste ${peerName}`
          : t`Sub ${peerName}`

  return (
    <dl
      tabIndex={-1}
      className="grid grid-cols-2 gap-x-6 gap-y-5 focus:outline-none sm:grid-cols-3"
      aria-live="polite"
    >
      <Figure
        label={`${countryName(HOME)}, ${year}`}
        own
        value={formatValue(getPoint(series, HOME, year).value, metric.id)}
        flag={flagOf(series, HOME, year)}
        note={placeText}
      />
      <Figure
        label={`${peerName}, ${year}`}
        value={formatValue(getPoint(series, peer, year).value, metric.id)}
        flag={flagOf(series, peer, year)}
      />
      <div className="col-span-2 border-t pt-4 sm:col-span-1 sm:border-l sm:border-t-0 sm:pl-6 sm:pt-0">
        <dt className="text-xs text-muted-foreground">
          <Trans>Diferență</Trans>
        </dt>
        <dd className="mt-1">
          <span className="block text-3xl font-semibold tabular-nums tracking-tight">
            {difference === null ? (
              '—'
            ) : (
              <>
                {signedNumber(difference)}{' '}
                <span
                  className="text-base font-medium tracking-normal text-muted-foreground"
                  aria-hidden="true"
                >
                  {differenceUnitShort(metric.id)}
                </span>
                <span className="sr-only">{differenceUnit(metric.id)}</span>
              </>
            )}
          </span>
          <span className="mt-1 block text-xs text-muted-foreground">{direction}</span>
          {offersCommonYear ? (
            <Button
              type="button"
              variant="link"
              className="h-auto min-h-9 px-0 py-1 text-xs text-primary underline"
              onClick={(event) => {
                // The action goes away once used; the keyboard stays at the figures it changed.
                event.currentTarget.closest('dl')?.focus()
                onYear(commonYear)
              }}
            >
              <Trans>Compară în {commonYear}</Trans>
            </Button>
          ) : null}
        </dd>
      </div>
    </dl>
  )
}

/** The flag in words, or that the year has no value. */
function flagOf(series: Series, geo: string, year: number): string {
  const point = getPoint(series, geo, year)
  if (point.value === null) return t`Fără valoare în ${year}`
  return point.flag === '' ? '' : flagLabel(point.flag)
}

type FigureProps = {
  readonly label: string
  readonly value: string
  readonly flag: string
  readonly note?: string
  readonly own?: boolean
}

function Figure({ label, value, flag, note, own = false }: FigureProps) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-1">
        <span
          className={cn('block text-3xl font-semibold tabular-nums tracking-tight', own && 'text-primary')}
        >
          {value}
        </span>
        {note ? <span className="mt-1 block text-xs text-muted-foreground">{note}</span> : null}
        {flag !== '' ? <span className="mt-1 block text-xs text-muted-foreground">{flag}</span> : null}
      </dd>
    </div>
  )
}
