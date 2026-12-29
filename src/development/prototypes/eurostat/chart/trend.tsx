import { useId, useState, type KeyboardEvent } from 'react'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { ChevronDown } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { getPoint, getYears, type Observation, type Series } from '@/features/eurostat/model'
import { niceScale } from '@/features/statistics/lib/period-chart'
import { cn } from '@/lib/utils'
import { countryName, flagLabel, formatValue, type Metric } from '../labels'
import {
  HOME,
  differenceOf,
  differenceUnit,
  differenceUnitShort,
  isBreak,
  percent,
  segmentsOf,
  signedNumber,
} from './math'

type Props = {
  readonly series: Series
  readonly peer: string
  readonly year: number
  readonly metric: Metric
  readonly onYear: (year: number) => void
}

/** The annual lines of Romania and the peer. Hover only reads a year; a click or the arrow keys select it. */
export function Trend({ series, peer, year, metric, onYear }: Props) {
  const id = useId()
  const [hover, setHover] = useState<number | null>(null)

  const years = getYears(series)
  const home = years.map((item) => getPoint(series, HOME, item))
  const other = years.map((item) => getPoint(series, peer, item))
  const points = [...home, ...other]
  const values = points.flatMap((point) => (point.value === null ? [] : [point.value]))
  const flags = [
    ...new Set(
      points.filter((point) => point.value !== null && point.flag !== '').map((point) => point.flag)
    ),
  ]
  const hasBreak = points.some((point) => point.value !== null && isBreak(point))
  const hasGap = points.some((point) => point.value === null)

  if (years.length === 0 || values.length === 0) {
    return (
      <p className="flex h-64 items-center justify-center border-y text-sm text-muted-foreground">
        <Trans>Eurostat nu are valori pentru această comparație.</Trans>
      </p>
    )
  }

  const scale = niceScale(Math.min(...values), Math.max(...values), 5)
  const x = (item: number) => (years.indexOf(item) + 0.5) / years.length
  const y = (value: number) => (scale.to - value) / (scale.to - scale.from || 1)
  const reading = hover ?? year
  const last = years.length - 1

  const onKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const selected = years.indexOf(year)
    const from = selected === -1 ? last : selected
    const back = event.key === 'ArrowLeft' || event.key === 'ArrowDown'
    const forward = event.key === 'ArrowRight' || event.key === 'ArrowUp'
    const target = back
      ? from - 1
      : forward
        ? from + 1
        : event.key === 'Home'
          ? 0
          : event.key === 'End'
            ? last
            : null
    if (target === null) return
    event.preventDefault()
    setHover(null)
    const next = years[Math.max(0, Math.min(last, target))]
    if (next !== undefined && next !== year) onYear(next)
  }

  const readingText = (item: number) => {
    const describe = (geo: string) => {
      const point = getPoint(series, geo, item)
      const note = point.value !== null && point.flag !== '' ? ` (${flagLabel(point.flag)})` : ''
      return `${countryName(geo)}: ${point.value === null ? t`fără valoare` : formatValue(point.value, metric.id)}${note}`
    }
    return `${item}. ${describe(HOME)}. ${describe(peer)}.`
  }

  return (
    <figure aria-labelledby={`${id}-title`}>
      <figcaption
        id={`${id}-title`}
        className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1"
      >
        <span className="text-sm font-semibold">
          <Trans>Evoluție anuală</Trans>
        </span>
        <span className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
          <LegendKey geo={HOME} />
          <LegendKey geo={peer} />
        </span>
      </figcaption>

      <div className="mt-5 pl-14">
        <div
          role="slider"
          tabIndex={0}
          aria-label={t`Anul selectat`}
          aria-valuemin={years[0]}
          aria-valuemax={years[last]}
          aria-valuenow={year}
          aria-valuetext={readingText(year)}
          onKeyDown={onKey}
          onPointerLeave={() => setHover(null)}
          className="relative cursor-pointer touch-pan-y select-none rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-4 focus-visible:ring-offset-background"
        >
          <div className="relative h-64 sm:h-80 lg:h-[26rem]">
            {scale.ticks.map((tick) => (
              <div key={tick} className="absolute inset-x-0" style={{ top: percent(y(tick)) }}>
                <span
                  className={cn(
                    'absolute inset-x-0 border-t',
                    tick === 0 ? 'border-foreground/50' : 'border-border'
                  )}
                />
                <span className="absolute right-full -translate-y-1/2 whitespace-nowrap pr-3 text-xs tabular-nums text-muted-foreground">
                  {formatValue(tick, metric.id)}
                </span>
              </div>
            ))}

            {years.includes(year) ? (
              <span
                className="absolute inset-y-0 border-l border-foreground/60"
                style={{ left: percent(x(year)) }}
              />
            ) : null}
            {hover !== null && hover !== year ? (
              <span
                className="absolute inset-y-0 border-l border-dashed border-foreground/40"
                style={{ left: percent(x(hover)) }}
              />
            ) : null}

            <svg
              viewBox="0 0 1000 1000"
              preserveAspectRatio="none"
              className="absolute inset-0 size-full overflow-visible"
              aria-hidden="true"
            >
              {[
                { key: 'peer', points: other, tone: 'stroke-chart-2', width: 2 },
                { key: 'home', points: home, tone: 'stroke-primary', width: 2.5 },
              ].map((line) =>
                segmentsOf(line.points).map((segment) => (
                  <polyline
                    key={`${line.key}-${segment[0]?.year}`}
                    points={segment
                      .map((point) => `${x(point.year) * 1000},${y(point.value ?? 0) * 1000}`)
                      .join(' ')}
                    fill="none"
                    className={line.tone}
                    strokeWidth={line.width}
                    strokeLinejoin="round"
                    vectorEffect="non-scaling-stroke"
                  />
                ))
              )}
            </svg>

            {[...other, ...home].map((point) =>
              point.value === null ? null : (
                <Marker
                  key={`${point.geo}-${point.year}`}
                  point={point}
                  left={x(point.year)}
                  top={y(point.value)}
                  active={point.year === reading}
                />
              )
            )}

            <Reading
              series={series}
              peer={peer}
              year={reading}
              metric={metric}
              left={x(reading)}
              visible={hover !== null}
            />
          </div>

          <div className="relative mt-2 h-6 text-xs tabular-nums" aria-hidden="true">
            {years.map((item, index) => (
              <span
                key={item}
                className={cn(
                  'absolute -translate-x-1/2 rounded-sm px-1 py-0.5',
                  item === year ? 'bg-foreground font-semibold text-background' : 'text-muted-foreground',
                  // On a phone every third year keeps its label, less the ones the selected year would touch.
                  item !== year &&
                    ((last - index) % 3 !== 0 || Math.abs(item - year) === 1) &&
                    'max-sm:hidden'
                )}
                style={{ left: percent(x(item)) }}
              >
                {item}
              </span>
            ))}
          </div>

          <div className="absolute inset-0 flex" aria-hidden="true">
            {years.map((item) => (
              <div
                key={item}
                className="h-full flex-1"
                onPointerEnter={(event) => {
                  if (event.pointerType === 'mouse') setHover(item)
                }}
                onClick={() => onYear(item)}
              />
            ))}
          </div>
        </div>
      </div>

      <div className="mt-3 space-y-1 text-xs leading-relaxed text-muted-foreground">
        {hasBreak ? (
          <p>
            <Trans>
              Linia se întrerupe la o ruptură de serie: valorile dinainte și de după nu sunt direct
              comparabile.
            </Trans>
          </p>
        ) : null}
        {hasGap ? (
          <p>
            <Trans>Anii fără valoare rămân goi, fără estimări.</Trans>
          </p>
        ) : null}
        {flags.length > 0 ? (
          <p>
            <Trans>Marcaje Eurostat în serie:</Trans>{' '}
            {flags.map((flag) => `${flag} = ${flagLabel(flag)}`).join(' · ')}.
          </p>
        ) : null}
      </div>

      <Values series={series} peer={peer} year={year} metric={metric} years={years} />
    </figure>
  )
}

/** Filled for Romania, hollow for the peer: the two lines never differ by colour alone. */
function LegendKey({ geo }: { readonly geo: string }) {
  const own = geo === HOME
  return (
    <span
      className={cn('inline-flex items-center gap-2', own ? 'font-semibold text-primary' : 'text-foreground')}
    >
      <span className="relative inline-flex w-5 items-center justify-center" aria-hidden="true">
        <span className={cn('absolute inset-x-0 h-0.5', own ? 'bg-primary' : 'bg-chart-2')} />
        <span
          className={cn(
            'relative size-2 rounded-full border-2',
            own ? 'border-primary bg-primary' : 'border-chart-2 bg-background'
          )}
        />
      </span>
      {countryName(geo)}
    </span>
  )
}

function Marker({
  point,
  left,
  top,
  active,
}: {
  readonly point: Observation
  readonly left: number
  readonly top: number
  readonly active: boolean
}) {
  const own = point.geo === HOME
  return (
    <span
      className={cn(
        'absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-2',
        active ? 'size-3' : 'size-2',
        own ? 'border-primary bg-primary' : 'border-chart-2 bg-background'
      )}
      style={{ left: percent(left), top: percent(top) }}
      aria-hidden="true"
    >
      {point.flag !== '' ? (
        <span
          className={cn(
            'absolute left-1/2 -translate-x-1/2 text-[11px] font-medium leading-none text-foreground',
            own ? 'bottom-full mb-1' : 'top-full mt-1'
          )}
        >
          {point.flag}
        </span>
      ) : null}
    </span>
  )
}

type ReadingProps = {
  readonly series: Series
  readonly peer: string
  readonly year: number
  readonly metric: Metric
  readonly left: number
  readonly visible: boolean
}

/** The tooltip of the year under the pointer. The selected year is already read by the summary above the chart. */
function Reading({ series, peer, year, metric, left, visible }: ReadingProps) {
  if (!visible) return null
  const difference = differenceOf(series, peer, year)
  return (
    <div
      className={cn(
        'pointer-events-none absolute top-0 z-10 w-52 rounded-md border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-md',
        left > 0.5 ? '-translate-x-full' : ''
      )}
      style={{ left: `calc(${percent(left)} ${left > 0.5 ? '-' : '+'} 0.75rem)` }}
      aria-hidden="true"
    >
      <p className="font-semibold tabular-nums">{year}</p>
      <dl className="mt-1.5 space-y-1">
        {[HOME, peer].map((geo) => {
          const point = getPoint(series, geo, year)
          return (
            <div key={geo}>
              <div className="flex items-baseline justify-between gap-3">
                <dt className={geo === HOME ? 'font-medium text-primary' : ''}>{countryName(geo)}</dt>
                <dd className="font-medium tabular-nums">
                  {point.value === null ? <Trans>fără valoare</Trans> : formatValue(point.value, metric.id)}
                </dd>
              </div>
              {point.value !== null && point.flag !== '' ? (
                <p className="text-muted-foreground">{flagLabel(point.flag)}</p>
              ) : null}
            </div>
          )
        })}
        <div className="flex items-baseline justify-between gap-3 border-t pt-1">
          <dt className="text-muted-foreground">
            <Trans>Diferență</Trans>
          </dt>
          <dd className="font-medium tabular-nums">
            {difference === null ? '—' : `${signedNumber(difference)} ${differenceUnitShort(metric.id)}`}
          </dd>
        </div>
      </dl>
    </div>
  )
}

type ValuesProps = Omit<Props, 'onYear'> & { readonly years: readonly number[] }

function Values({ series, peer, year, metric, years }: ValuesProps) {
  const cell = (point: Observation) =>
    point.value === null ? (
      <span className="text-muted-foreground">
        <Trans>fără valoare</Trans>
      </span>
    ) : (
      <>
        {formatValue(point.value, metric.id)}
        {point.flag !== '' ? (
          <span className="block text-xs text-muted-foreground">{flagLabel(point.flag)}</span>
        ) : null}
      </>
    )
  return (
    <Collapsible className="mt-2">
      <CollapsibleTrigger asChild>
        <Button variant="ghost" size="sm" className="group -ml-3 min-h-10">
          <Trans>Valorile exacte, pe ani</Trans>
          <ChevronDown
            className="size-4 transition-transform group-data-[state=open]:rotate-180 motion-reduce:transition-none"
            aria-hidden="true"
          />
        </Button>
      </CollapsibleTrigger>
      <CollapsibleContent>
        <Table className="tabular-nums">
          <caption className="sr-only">
            {metric.title}, {metric.unit}
          </caption>
          <TableHeader>
            <TableRow>
              <TableHead scope="col">
                <Trans>An</Trans>
              </TableHead>
              <TableHead scope="col" className="text-right">
                {countryName(HOME)}
              </TableHead>
              <TableHead scope="col" className="text-right">
                {countryName(peer)}
              </TableHead>
              <TableHead scope="col" className="text-right">
                <Trans>Diferență</Trans>, {differenceUnit(metric.id)}
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {[...years].reverse().map((item) => {
              const difference = differenceOf(series, peer, item)
              return (
                <TableRow key={item} data-state={item === year ? 'selected' : undefined}>
                  <TableHead scope="row" className="h-auto py-2 text-foreground">
                    {item}
                    {item === year ? (
                      <span className="sr-only">
                        {' '}
                        <Trans>(anul selectat)</Trans>
                      </span>
                    ) : null}
                  </TableHead>
                  <TableCell className="text-right align-top">{cell(getPoint(series, HOME, item))}</TableCell>
                  <TableCell className="text-right align-top">{cell(getPoint(series, peer, item))}</TableCell>
                  <TableCell className="text-right align-top">
                    {difference === null ? '—' : signedNumber(difference)}
                  </TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      </CollapsibleContent>
    </Collapsible>
  )
}
