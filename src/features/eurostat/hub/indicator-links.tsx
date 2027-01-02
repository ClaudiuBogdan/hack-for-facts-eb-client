import { Trans } from '@lingui/react/macro'
import { Link } from '@tanstack/react-router'
import { ChevronRight } from 'lucide-react'
import { EU, type MetricId } from '@/features/eurostat/model'
import { HOME } from '../explorer/chart/math'
import { openingOf } from '../explorer/chart/opening'
import { countryName, flagLabel, formatDay, formatValue, metricGroups, type Metric } from '../explorer/labels'
import { usePublication, useSeriesOf } from '../explorer/publication'

const COLUMNS =
  'grid grid-cols-[minmax(0,1fr)_4rem_4rem_1rem] gap-x-3 sm:grid-cols-[minmax(0,1fr)_6rem_6rem_1rem] sm:gap-x-4'

interface Props {
  readonly metrics: readonly { readonly id: MetricId }[]
  /** The year in the query; without it each comparison opens in its latest common year. */
  readonly year?: number
  /** The search to come back to. */
  readonly returnQuery?: string
}

/**
 * The reviewed comparisons, each a link to its dataset's own page in the release whose figures are printed here.
 * Needs a release. Only figures: the chart and the map are on the page that opens.
 */
export function IndicatorLinks({ metrics, year, returnQuery }: Props) {
  const seriesOf = useSeriesOf()
  const shown = new Set(metrics.map(({ id }) => id))
  const groups = metricGroups()
    .map((group) => ({ ...group, metrics: group.metrics.filter(({ id }) => shown.has(id)) }))
    .filter((group) => group.metrics.length > 0)
  // Usually one day; the datasets of a release can also be retrieved on different ones.
  const retrieved = [...new Set(metrics.map(({ id }) => formatDay(seriesOf(id).retrieved)))].join(', ')

  return (
    <div>
      <div className={`${COLUMNS} border-b border-border px-2 pb-2 text-right text-xs`} aria-hidden="true">
        <span />
        <span className="font-medium text-primary">{countryName(HOME)}</span>
        <span className="text-muted-foreground">{countryName(EU)}</span>
      </div>
      {groups.map((group) => (
        <section key={group.label} aria-label={group.label}>
          <h3 className="px-2 pt-4 pb-1 text-xs text-muted-foreground">{group.label}</h3>
          <ul className="divide-y divide-border/70">
            {group.metrics.map((metric) => (
              <li key={metric.id}>
                <IndicatorLink metric={metric} year={year} returnQuery={returnQuery} />
              </li>
            ))}
          </ul>
        </section>
      ))}
      <p className="px-2 pt-3 text-xs text-muted-foreground">
        <Trans>Sursa: Eurostat, valori preluate la {retrieved}.</Trans>
      </p>
    </div>
  )
}

function IndicatorLink({
  metric,
  year,
  returnQuery,
}: {
  readonly metric: Metric
  readonly year?: number
  readonly returnQuery?: string
}) {
  const publication = usePublication()
  const opening = openingOf(useSeriesOf()(metric.id), EU, year)
  const flagged = opening ? [opening.home, opening.peer].filter(({ value, flag }) => value !== null && flag) : []
  const outsideYear = opening?.outsideYear
  return (
    <Link
      to="/eurostat/$code"
      // A page of values is read only when it is opened.
      preload={false}
      params={{ code: metric.code.toUpperCase() }}
      search={{ publication, indicator: metric.id, year }}
      state={{ eurostatQuery: returnQuery }}
      data-result="indicator"
      className={`${COLUMNS} group min-h-14 scroll-mt-32 items-center rounded-md px-2 py-2 hover:bg-muted focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring`}
    >
      <span className="min-w-0">
        <span className="block text-sm font-medium leading-snug group-hover:text-primary">{metric.title}</span>
        <span className="flex flex-wrap gap-x-2 text-xs text-muted-foreground">
          <span>{metric.unit}</span>
          {opening ? <span className="tabular-nums">{opening.year}</span> : null}
          {/* Two values share the row, so each flag names its country. */}
          {flagged.map(({ geo, flag }) => (
            <span key={geo}>
              {countryName(geo)} ({flagLabel(flag)})
            </span>
          ))}
          {outsideYear === undefined ? null : (
            <span className="tabular-nums">
              <Trans>Fără date în {outsideYear}</Trans>
            </span>
          )}
        </span>
      </span>
      <span className="text-right text-sm font-semibold tabular-nums">
        <span className="sr-only">{countryName(HOME)}: </span>
        {formatValue(opening?.home.value ?? null, metric.id)}
      </span>
      <span className="text-right text-sm tabular-nums text-muted-foreground">
        <span className="sr-only">{countryName(EU)}: </span>
        {formatValue(opening?.peer.value ?? null, metric.id)}
      </span>
      <ChevronRight className="size-4 text-muted-foreground group-hover:text-primary" aria-hidden="true" />
    </Link>
  )
}
