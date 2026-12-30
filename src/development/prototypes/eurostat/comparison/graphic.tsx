import { useState, type KeyboardEvent, type PointerEvent } from 'react'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { Button } from '@/components/ui/button'
import { EU, MEMBERS, getPoint, getYears, type Observation, type Series } from '@/features/eurostat/model'
import { cn } from '@/lib/utils'
import { HOME, isBreak, percent, rankingOf, segmentsOf } from '../chart/math'
import { countryName, flagLabel, formatValue, type Metric } from '../labels'
import { CountryList } from './country-list'
import { Strips, StripsNote } from './distribution'
import { Rail } from './rail'
import { Dot, Gap, Levels, Line, Margin } from './plot-marks'
import { clamp, scaleOf, type Scale } from './scale'
import { Whole } from './whole'

/** What stands behind Romania and the peer: nothing, every state's line, or each year's spread of values. */
export type Choice = 'pair' | 'lines' | 'distribution'

type Props = {
  readonly series: Series
  readonly peer: string
  readonly metric: Metric
  /** The selected year. */
  readonly year: number
  /** The year being read: the one under the pointer, else the selected one. */
  readonly shown: number
  readonly onYear: (year: number) => void
  readonly onHover: (year: number | null) => void
  readonly onPeer: (geo: string) => void
  /** `null` until the reader chooses: the pair on a narrow page, the distribution on a wide one. */
  readonly choice: Choice | null
  readonly onChoice: (choice: Choice) => void
}

/** The page's two forms, chosen by CSS alone. `height` is the plot's, in the pixels of `box`; the rail counts on it. */
const NARROW = { id: 'narrow', height: 320, box: 'h-80', visible: '@5xl/comparison:hidden' } as const
const WIDE = { id: 'wide', height: 560, box: 'h-140', visible: 'hidden @5xl/comparison:block' } as const
type Form = typeof NARROW | typeof WIDE

/** Room at each side of the plot, so the first and last points are whole. */
const SIDE = 0.035

/** Romania and the peer over the years; on a wide page the values of the year read run into its ranking. */
export function Graphic(props: Props) {
  const { series, peer, metric, shown, onPeer, choice } = props
  const [traced, setTraced] = useState<string | null>(null)

  const pair = series.observations.filter(({ geo }) => geo === HOME || geo === peer)
  const pairScale = scaleOf(pair)
  const fullScale = scaleOf(series.observations)
  const { missing, total } = rankingOf(series, shown)
  const absent = missing.map(({ geo }) => countryName(geo)).join(', ')
  const wideMode = choice ?? 'distribution'
  const widePair = wideMode === 'pair'

  if (!pair.some(({ value }) => value !== null)) {
    return (
      <p className="flex h-64 items-center justify-center border-y text-sm text-muted-foreground">
        <Trans>Eurostat nu are valori pentru această comparație.</Trans>
      </p>
    )
  }

  return (
    <div className="grid min-w-0 @5xl/comparison:grid-cols-[minmax(0,1fr)_17rem]">
      {[
        { form: NARROW, mode: choice ?? 'pair' },
        { form: WIDE, mode: wideMode },
      ].map(({ form, mode }) => (
        <View
          key={form.id}
          {...props}
          form={form}
          mode={mode}
          scale={mode === 'pair' ? pairScale : fullScale}
          traced={mode === 'pair' ? null : traced}
        />
      ))}

      <section aria-labelledby="eurostat-rail" className={cn('min-w-0', WIDE.visible)}>
        <div className="flex h-12 items-center pb-3 pl-10">
          <h2 id="eurostat-rail" className="text-sm font-semibold tabular-nums">
            <Trans>Statele UE în {shown} ↓</Trans>
          </h2>
        </div>
        <div className={WIDE.box}>
          <Rail
            series={series}
            peer={peer}
            year={shown}
            metric={metric}
            scale={widePair ? pairScale : fullScale}
            pairOnly={widePair}
            traced={widePair ? null : traced}
            onTrace={setTraced}
            onPeer={onPeer}
          />
        </div>
        <p className="mt-2 pl-10 text-xs leading-relaxed text-muted-foreground">
          {total === 1 ? (
            <Trans>Un singur stat are date pentru {shown}. Nu se poate stabili un clasament.</Trans>
          ) : total > 1 ? (
            <Trans>Selectează o țară pentru comparație.</Trans>
          ) : null}{' '}
          {total > 1 && absent ? (
            <Trans>
              Fără valoare în {shown}: {absent}.
            </Trans>
          ) : null}
        </p>
      </section>

      <div className={cn('mt-8', NARROW.visible)}>
        <CountryList series={series} peer={peer} year={shown} metric={metric} onPeer={onPeer} />
      </div>
    </div>
  )
}

type ViewProps = Props & {
  readonly form: Form
  readonly mode: Choice
  /** Fits Romania and the peer alone in the pair, every state otherwise. */
  readonly scale: Scale
  readonly traced: string | null
}

function View(plot: ViewProps) {
  const { series, peer, metric, form, mode, onChoice } = plot
  const years = getYears(series)
  // The distribution also sets every state's years side by side, so all their breaks count there too.
  const interrupted = (mode === 'pair' ? [HOME, peer] : [...MEMBERS, EU]).some((geo) =>
    segmentsOf(years.map((year) => getPoint(series, geo, year)))
      .slice(1)
      .some(([first]) => isBreak(first))
  )
  const modes: readonly { readonly value: Choice; readonly label: string }[] = [
    { value: 'distribution', label: t`Distribuție` },
    { value: 'lines', label: t`Toate liniile` },
    { value: 'pair', label: t`Doar selecția` },
  ]
  const span = `${years[0]}–${years[years.length - 1]}`
  const peerName = countryName(peer)
  const reported = series.observations.filter(
    ({ geo, value }) => (geo === HOME || geo === peer) && value !== null
  )
  const flags = [...new Set(reported.flatMap(({ flag }) => lettersOf(flag)))].sort()
  const title = `eurostat-trend-${form.id}`

  return (
    <section aria-labelledby={title} className={cn('min-w-0', form.visible)}>
      <div className="flex flex-wrap items-center justify-between gap-x-3 @5xl/comparison:h-12 @5xl/comparison:flex-nowrap @5xl/comparison:pb-3">
        <h2 id={title} className="text-sm font-semibold leading-tight tabular-nums">
          {span}
          <span className={form === NARROW ? 'sr-only' : undefined}>
            {' '}
            · <Whole>{metric.unit}</Whole>
          </span>
        </h2>
        <div role="group" aria-label={t`Ce arată graficul`} className="-mx-2 flex shrink-0">
          {modes.map(({ value, label }) => (
            <Button
              key={value}
              type="button"
              variant="ghost"
              aria-pressed={mode === value}
              onClick={() => onChoice(value)}
              className={cn(
                'h-11 px-2 text-xs @5xl/comparison:h-8',
                mode === value
                  ? 'font-semibold underline decoration-2 underline-offset-8'
                  : 'font-normal text-muted-foreground'
              )}
            >
              {label}
            </Button>
          ))}
        </div>
      </div>

      <Plot {...plot} years={years} flagged={flags.length > 0} />

      <p className="mt-3 text-xs leading-relaxed text-muted-foreground @5xl/comparison:pl-12">
        <Trans>
          Zona albastră arată diferența dintre România și <Whole>{peerName}</Whole>.
        </Trans>{' '}
        {mode === 'distribution' ? <StripsNote series={series} years={years} /> : null}
        {mode === 'lines' ? <Trans>Liniile subțiri sunt celelalte state UE.</Trans> : null}{' '}
        {mode === 'lines' && peer !== EU ? (
          <Trans>
            Linia punctată reprezintă <Whole>UE-27</Whole>.
          </Trans>
        ) : null}{' '}
        {!interrupted ? null : mode === 'pair' ? (
          <Trans>
            O ruptură de serie întrerupe linia. Valorile de o parte și de alta nu sunt direct comparabile.
          </Trans>
        ) : (
          <Trans>
            Seriile unor state au rupturi. Valorile dinainte și de după o ruptură nu sunt direct comparabile.
          </Trans>
        )}{' '}
        {flags.length > 0 ? (
          <>
            <Trans>Marcaje Eurostat</Trans> {flags.map((flag) => `${flag} = ${flagLabel(flag)}`).join(' · ')}.
          </>
        ) : null}
      </p>
    </section>
  )
}

/** Eurostat joins flags in one string (`bp`). */
const lettersOf = (flag: string): readonly string[] => [...flag.replace(/[\s,]/gu, '')]

const keyOf = ({ geo, year }: Observation) => `${geo}-${year}`

type PlotProps = ViewProps & {
  readonly years: readonly number[]
  readonly flagged: boolean
}

function Plot({
  series,
  peer,
  metric,
  year,
  shown,
  onYear,
  onHover,
  form,
  mode,
  scale,
  traced,
  years,
  flagged,
}: PlotProps) {
  const last = years.length - 1
  const step = (1 - 2 * SIDE) / Math.max(last, 1)
  const x = (item: number) => (last === 0 ? 0.5 : SIDE + step * years.indexOf(item))
  const line = (geo: string) => years.map((item) => getPoint(series, geo, item))
  const home = line(HOME)
  const other = line(peer)
  const others = [...MEMBERS, EU].filter((geo) => geo !== HOME && geo !== peer)
  const strokes = { x, y: scale.y }
  // A value between two gaps belongs to no line: it gets the same dot as in the pair.
  const lonely = new Set(
    [...segmentsOf(home), ...segmentsOf(other)].flatMap((run) => (run.length === 1 ? run.map(keyOf) : []))
  )

  const yearAt = (event: { clientX: number; currentTarget: HTMLElement }) => {
    const { left, width } = event.currentTarget.getBoundingClientRect()
    const along = ((event.clientX - left) / width - SIDE) / (1 - 2 * SIDE)
    return years[Math.round(clamp(along) * last)] ?? year
  }
  const onMove = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'mouse') onHover(yearAt(event))
  }
  const onKey = (event: KeyboardEvent) => {
    const from = years.indexOf(year)
    const targets: Readonly<Record<string, number>> = {
      ArrowLeft: from - 1,
      ArrowDown: from - 1,
      ArrowRight: from + 1,
      ArrowUp: from + 1,
      Home: 0,
      End: last,
    }
    const target = targets[event.key]
    if (target === undefined) return
    event.preventDefault()
    onHover(null)
    const next = years[clamp(target, 0, last)]
    if (next !== undefined && next !== year) onYear(next)
  }

  const describe = (geo: string) => {
    const { value, flag } = getPoint(series, geo, year)
    const text = value === null ? t`fără valoare` : formatValue(value, metric.id)
    return `${countryName(geo)}: ${text}${value !== null && flag ? ` (${flagLabel(flag)})` : ''}`
  }
  const flagsAt = (item: number) =>
    [
      ...new Set(
        [getPoint(series, HOME, item), getPoint(series, peer, item)].flatMap(({ value, flag }) =>
          value === null ? [] : lettersOf(flag)
        )
      ),
    ].join('')

  return (
    // The right margin belongs to the two labels: no line reaches it.
    <div className="pl-12 pr-24">
      <div className="@container/plot">
        <div
          role="slider"
          tabIndex={0}
          aria-label={t`Anul selectat`}
          aria-valuemin={years[0]}
          aria-valuemax={years[last]}
          aria-valuenow={year}
          aria-valuetext={`${year}. ${describe(HOME)}. ${describe(peer)}.`}
          onKeyDown={onKey}
          onPointerMove={onMove}
          onPointerLeave={() => onHover(null)}
          onClick={(event) => onYear(yearAt(event))}
          className="cursor-pointer touch-pan-y select-none rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <div className={cn('relative', form.box)}>
            {scale.ticks.map((tick) => (
              <div
                key={tick}
                className={cn('absolute inset-x-0 border-t', tick === 0 && 'border-foreground/50')}
                style={{ top: percent(scale.y(tick)) }}
              >
                <span className="absolute right-full -translate-y-1/2 whitespace-nowrap pr-2 text-xs tabular-nums text-muted-foreground">
                  {formatValue(tick, metric.id)}
                </span>
              </div>
            ))}

            <svg
              viewBox="0 0 1000 1000"
              preserveAspectRatio="none"
              className="absolute inset-0 size-full overflow-hidden"
              aria-hidden="true"
            >
              {mode === 'distribution' ? (
                <Strips series={series} years={years} shown={shown} step={step} {...strokes} />
              ) : null}
              {mode === 'lines'
                ? others.map((geo) => (
                    <Line
                      key={geo}
                      points={line(geo)}
                      {...strokes}
                      className={geo === EU ? 'stroke-chart-3' : 'stroke-chart-5 opacity-60'}
                      loneClassName={geo === EU ? 'stroke-chart-3' : 'stroke-chart-4'}
                      dashed={geo === EU}
                      width={1}
                    />
                  ))
                : null}
              <Gap home={home} other={other} {...strokes} />
              {traced && others.includes(traced) ? (
                <Line points={line(traced)} {...strokes} className="stroke-foreground" width={2} />
              ) : null}
              <Line points={other} {...strokes} className="stroke-chart-2" width={2.5} />
              <Line points={home} {...strokes} className="stroke-primary" width={4} />
            </svg>

            <Levels home={home} other={other} year={shown} {...strokes} />
            {[...other, ...home].map((point) =>
              mode === 'pair' || point.year === shown || lonely.has(keyOf(point)) ? (
                <Dot key={keyOf(point)} point={point} {...strokes} active={point.year === shown} />
              ) : null
            )}
            <Margin
              series={series}
              peer={peer}
              metric={metric}
              year={shown}
              height={form.height}
              y={scale.y}
            />
          </div>

          <div className="relative mt-2 h-6 text-xs tabular-nums" aria-hidden="true">
            {years.map((item, index) => (
              <span
                key={item}
                className={cn(
                  'absolute -translate-x-1/2 rounded-sm px-1 py-0.5',
                  item === shown ? 'bg-foreground font-semibold text-background' : 'text-muted-foreground',
                  // At phone widths, keep the endpoints and midpoint clear of the active year.
                  item !== shown &&
                    (![0, Math.round(last / 2), last].includes(index) || Math.abs(item - shown) < 3) &&
                    '@max-md/plot:hidden'
                )}
                style={{ left: percent(x(item)) }}
              >
                {item}
              </span>
            ))}
          </div>
          {flagged ? (
            <div className="relative h-4 text-[11px] leading-4 text-muted-foreground" aria-hidden="true">
              {years.map((item) => (
                <span key={item} className="absolute -translate-x-1/2" style={{ left: percent(x(item)) }}>
                  {flagsAt(item)}
                </span>
              ))}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  )
}
