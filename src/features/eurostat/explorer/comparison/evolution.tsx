import { plural, t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { getPoint, getYears, homeOf, type Comparable } from '@/features/eurostat/model'
import { caveatsOf, differenceOf, hasOtherDefinition, isBreak, rankingOf, subtract } from '../chart/math'
import { countryName, flagLabel, flaggedYearsText, periodSpan } from '../labels'
import { Comparison, type ComparisonProps } from './lead'
import { UnitSuffix, Whole } from './whole'

type Props = ComparisonProps & { readonly onYear: (year: number) => void }

/** The distance to the peer over the years: the last step, the two extremes, and what limits the comparison. */
export function Evolution({ series, peer, metric, year, onYear }: Props) {
  const periods = getYears(series)
  const gaps = periods.flatMap((item) => {
    const difference = differenceOf(series, peer, item)
    return difference === null ? [] : [{ year: item, size: Math.abs(difference) }]
  })
  if (gaps.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        <Trans>Date insuficiente pentru comparație.</Trans>
      </p>
    )
  }

  // The latest year wins a tie.
  const ordered = [...gaps].sort((a, b) => a.size - b.size || b.year - a.year)
  const closest = ordered[0]
  const largest = ordered[ordered.length - 1].size
  const farthest = ordered.find(({ size }) => size === largest) ?? closest
  const extremes =
    gaps.length < 3 || closest.size === farthest.size
      ? []
      : [
          { id: 'farthest', label: t`Cel mai departe`, year: farthest.year },
          { id: 'closest', label: t`Cel mai aproape`, year: closest.year },
        ]
  const tied =
    extremes.length > 0 && [closest, farthest].some(({ size }) => gaps.filter((gap) => gap.size === size).length > 1)
  const peerName = metric.placeName(peer)
  // Include missing pairs at either end of the source period as well as internal gaps.
  const isSparse = gaps.length < periods[periods.length - 1] - periods[0] + 1
  const caveats = caveatsOf(series, peer)
  const breaks = flaggedYearsText(caveats.breaks, metric)
  const definitions = flaggedYearsText(caveats.definitions, metric)

  return (
    <div className="max-w-3xl">
      <h2 className="text-base font-semibold">
        <Trans>
          Distanța față de <Whole>{peerName}</Whole>
        </Trans>
      </h2>
      <p className="text-xs tabular-nums text-muted-foreground">
        {periodSpan(metric, gaps[0].year, gaps[gaps.length - 1].year)}
        {!metric.gapUnit ? <UnitSuffix unit={metric.unit} /> : null}
        {isSparse ? ` · ${pairsText(gaps.length, metric.isAnnual)}` : null}
      </p>

      <YearChange series={series} peer={peer} metric={metric} year={year} />

      {extremes.length > 0 ? (
        <ul className="mt-3 grid gap-x-8 border-t @3xl/comparison:grid-cols-2">
          {extremes.map((extreme) => (
            <li key={extreme.id}>
              <button
                type="button"
                onClick={() => onYear(extreme.year)}
                className="grid min-h-11 w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 border-b py-2.5 text-left text-sm hover:text-primary focus-visible:outline-2 focus-visible:outline-ring"
              >
                <span>
                  <span className="block text-xs text-muted-foreground">{extreme.label}</span>
                  <span className="block text-pretty tabular-nums">
                    <Comparison series={series} peer={peer} year={extreme.year} metric={metric} />
                  </span>
                </span>
                <span className="font-semibold tabular-nums underline underline-offset-4">
                  {metric.periodName(extreme.year)}
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      <div className="mt-3 space-y-1.5 text-pretty text-xs leading-relaxed tabular-nums text-muted-foreground">
        {tied ? (
          <p>
            {metric.isAnnual ? (
              <Trans>La distanțe egale, apare anul cel mai recent.</Trans>
            ) : (
              <Trans>La distanțe egale, apare perioada cea mai recentă.</Trans>
            )}
          </p>
        ) : null}
        {metric.timeNote ? <p>{metric.timeNote}</p> : null}
        {breaks ? (
          <p>
            <Trans>
              Eurostat semnalează rupturi de serie pentru {breaks}. Diferențele de dinainte și de după nu sunt direct
              comparabile.
            </Trans>
          </p>
        ) : null}
        {definitions ? (
          <p>
            <Trans>
              Eurostat indică o definiție diferită pentru {definitions}. Aceasta poate influența comparația.
            </Trans>
          </p>
        ) : null}
      </div>
    </div>
  )
}

/** In how many periods the two places can be compared. */
const pairsText = (count: number, isAnnual: boolean): string =>
  isAnnual
    ? plural(count, {
        one: '# an cu ambele valori',
        few: '# ani cu ambele valori',
        other: '# de ani cu ambele valori',
      })
    : plural(count, {
        one: '# perioadă cu ambele valori',
        few: '# perioade cu ambele valori',
        other: '# de perioade cu ambele valori',
      })

/** How much the home place and the peer moved since the period before. Nothing where neither can be compared. */
function YearChange({ series, peer, metric, year }: ComparisonProps) {
  const years = getYears(series)
  const before = years[years.indexOf(year) - 1]
  if (before === undefined) return null

  const home = homeOf(series)
  const changes = [home, peer].map((geo) => {
    const now = getPoint(series, geo, year)
    const then = getPoint(series, geo, before)
    // A missing value or a break in the series leaves nothing to subtract.
    const change =
      now.value === null || then.value === null || isBreak(now)
        ? null
        : [metric.signedGap(subtract(series, now.value, then.value)), metric.gapUnit].filter(Boolean).join(' ')
    // The flag does not prove a break, so the figure stays and carries the caveat.
    const redefined = change !== null && now.flag.includes('d') !== then.flag.includes('d')
    return { geo, change, redefined }
  })
  if (changes.every(({ change }) => change === null)) return null

  const current = metric.periodName(year)
  const previous = metric.periodName(before)
  return (
    <p className="mt-3 flex flex-wrap gap-x-5 gap-y-0.5 text-sm tabular-nums">
      <span className="text-muted-foreground">
        <Trans>
          {current} față de {previous}
        </Trans>
      </span>
      {changes.map(({ geo, change, redefined }) => (
        <span key={geo} className={geo === home ? 'text-primary' : undefined}>
          <Whole>{metric.placeName(geo)}</Whole>{' '}
          <span className="whitespace-nowrap font-semibold">{change ?? t`necomparabil`}</span>
          {redefined ? <span className="text-xs text-muted-foreground"> ({flagLabel('d')})</span> : null}
        </span>
      ))}
    </p>
  )
}

type RankCaveatProps = { readonly series: Comparable; readonly year: number }

/** The ranked states whose value follows another definition: their place is not strictly comparable. */
export function RankCaveat({ series, year }: RankCaveatProps) {
  const names = rankingOf(series, year)
    .ranked.filter(({ point }) => hasOtherDefinition(point))
    .map(({ geo }) => countryName(geo))
    .join(', ')
  if (!names) return null
  return (
    <p className="mt-3 text-xs text-muted-foreground">
      <Trans>Definiție diferită pentru {names}.</Trans>
    </p>
  )
}
