import { useEffect, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { CircleHelp } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  EU,
  MEMBERS,
  getPlaces,
  getPoint,
  getYears,
  homeOf,
  type Comparable,
  type Observation,
} from '@/features/eurostat/model'
import { cn } from '@/lib/utils'
import { isBreak, percent, segmentsOf } from '../chart/math'
import { flagLabel, periodSpan, type Measure } from '../labels'
import { Strips, StripsNote } from './distribution'
import { FlagRow, PeriodAxis } from './period-axis'
import { Dot, Gap, Levels, Line, Margin } from './plot-marks'
import { clamp, scaleOf } from './scale'
import { Whole } from './whole'
import { YearTooltip } from './year-tooltip'

/** What stands behind the two places: nothing, every state's line, or each year's spread of values. */
const CHOICES = ['pair', 'lines', 'distribution'] as const
export type Choice = (typeof CHOICES)[number]

type Props = {
  readonly series: Comparable
  readonly peer: string
  readonly metric: Measure
  /** The selected year. */
  readonly year: number
  readonly onYear: (year: number) => void
  /** `null` until the reader chooses: the two lines alone. */
  readonly choice: Choice | null
  readonly onChoice: (choice: Choice) => void
}

/** Room at each side of the plot, so the first and last points are whole. */
const SIDE = 0.035

/** With more periods than this, dots would hide the lines, and strips or flags would touch. */
const MOST_MARKED = 40

const isDense = (years: readonly number[]) => years.length > MOST_MARKED

/** Eurostat joins flags in one string (`bp`). */
const lettersOf = (flag: string): readonly string[] => [...flag.replace(/[\s,]/gu, '')]

const keyOf = ({ geo, year }: Observation) => `${geo}-${year}`

const largestMagnitude = (series: Comparable, isWanted: (geo: string) => boolean): number =>
  series.observations.reduce(
    (highest, { geo, value }) => (value !== null && isWanted(geo) ? Math.max(highest, Math.abs(value)) : highest),
    -Infinity
  )

/**
 * What can stand behind the pair: the other states, and the Union where its value is on their scale. Keep an outlying
 * aggregate off the background so it does not flatten the country lines, for negative totals too.
 */
function behindOf(series: Comparable, peer: string): readonly string[] {
  const isOutlying =
    largestMagnitude(series, (geo) => geo === EU) > largestMagnitude(series, (geo) => MEMBERS.includes(geo))
  return [...MEMBERS, ...(isOutlying ? [] : [EU])].filter(
    (geo) => geo !== homeOf(series) && geo !== peer && getPlaces(series).has(geo)
  )
}

/** What the data can show: the other states need to exist, and a strip needs room. */
function choicesFor(series: Comparable, behind: readonly string[]): readonly Choice[] {
  if (!behind.some((geo) => geo !== EU)) return ['pair']
  return isDense(getYears(series)) ? ['pair', 'lines'] : CHOICES
}

/** The home place and the peer over the years. The other states appear behind them only when asked for. */
export function Graphic(props: Props) {
  const { series, peer, metric, choice, onChoice } = props
  const home = homeOf(series)
  const behind = behindOf(series, peer)
  const choices = choicesFor(series, behind)
  const mode = choices.find((option) => option === choice) ?? 'pair'
  const years = getYears(series)
  const points = [home, peer].flatMap((geo) => years.map((year) => getPoint(series, geo, year)))

  if (points.every(({ value }) => value === null)) {
    return (
      <p className="flex h-64 items-center justify-center border-y text-sm text-muted-foreground">
        <Trans>Eurostat nu are valori pentru această comparație.</Trans>
      </p>
    )
  }

  const flags = [...new Set(points.flatMap(({ flag }) => lettersOf(flag)))].sort()
  const isInterrupted = (geos: readonly string[]) =>
    geos.some((geo) =>
      segmentsOf(years.map((year) => getPoint(series, geo, year)))
        .slice(1)
        .some(([first]) => isBreak(first))
    )

  return (
    <section aria-labelledby="eurostat-trend" className="@container/graphic w-full min-w-0">
      <Tabs
        value={mode}
        onValueChange={(value) => {
          const picked = choices.find((option) => option === value)
          if (picked) onChoice(picked)
        }}
      >
        <div className="flex items-center justify-between gap-3">
          {/* On a phone the tabs need the row, and the axis already prints the years. */}
          <h2
            id="eurostat-trend"
            className="whitespace-nowrap text-sm font-medium tabular-nums text-muted-foreground @max-md/graphic:sr-only"
          >
            <span className="sr-only">
              <Trans>Evoluție</Trans>{' '}
            </span>
            {periodSpan(metric, years[0], years[years.length - 1])}
          </h2>
          <div className="-mr-2 flex flex-1 items-center justify-between @md/graphic:flex-none @md/graphic:gap-2">
            {choices.length > 1 ? <ModeTabs choices={choices} /> : <span />}
            <Guide
              series={series}
              peer={peer}
              metric={metric}
              mode={mode}
              years={years}
              flags={flags}
              hasUnion={behind.includes(EU)}
            />
          </div>
        </div>

        {/* Only the open panel mounts its plot. The slider inside takes the focus, so the panel is not a second stop. */}
        {choices.map((value) => (
          <TabsContent key={value} value={value} tabIndex={undefined} className="mt-0">
            <Plot {...props} mode={value} years={years} behind={behind} flagged={flags.length > 0 && !isDense(years)} />
          </TabsContent>
        ))}
      </Tabs>

      {isInterrupted([home, peer]) ? (
        <p className="mt-2 text-xs text-muted-foreground @3xl/graphic:pl-12">
          <Trans>O ruptură de serie întrerupe linia. Valorile de o parte și de alta nu sunt direct comparabile.</Trans>
        </p>
      ) : mode !== 'pair' && isInterrupted(behind) ? (
        <p className="mt-2 text-xs text-muted-foreground @3xl/graphic:pl-12">
          <Trans>
            Seriile unor state au rupturi. Valorile dinainte și de după o ruptură nu sunt direct comparabile.
          </Trans>
        </p>
      ) : null}
    </section>
  )
}

/** The one choice of the chart: what the other states add to the two lines. Plain words, quieter than the view switch. */
function ModeTabs({ choices }: { readonly choices: readonly Choice[] }) {
  const labels: Record<Choice, string> = {
    pair: t`Comparație`,
    lines: t`Toate statele`,
    distribution: t`Distribuție`,
  }
  return (
    <TabsList
      aria-label={t`Ce arată graficul`}
      className="h-auto gap-3 rounded-none bg-transparent p-0 @md/graphic:gap-4"
    >
      {choices.map((value) => (
        <TabsTrigger
          key={value}
          value={value}
          className="group h-11 rounded-sm px-0 text-xs hover:text-foreground data-[state=active]:bg-transparent data-[state=active]:shadow-none @3xl/graphic:h-9"
        >
          <span className="border-b border-transparent py-0.5 group-data-[state=active]:border-foreground">
            {labels[value]}
          </span>
        </TabsTrigger>
      ))}
    </TabsList>
  )
}

type GuideProps = {
  readonly series: Comparable
  readonly peer: string
  readonly metric: Measure
  readonly mode: Choice
  readonly years: readonly number[]
  readonly flags: readonly string[]
  /** The Union's line is behind the pair. */
  readonly hasUnion: boolean
}

/** How to read what is drawn now, and nothing about what is not. */
function Guide({ series, peer, metric, mode, years, flags, hasUnion }: GuideProps) {
  const homeName = metric.placeName(homeOf(series))
  const peerName = metric.placeName(peer)
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={t`Cum se citește graficul`}
          className="size-11 text-muted-foreground @3xl/graphic:size-9"
        >
          <CircleHelp className="size-4" aria-hidden="true" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" aria-label={t`Cum se citește graficul`} className="space-y-2 text-sm leading-relaxed">
        <p>
          <Trans>
            Zona albastră arată diferența dintre <Whole>{homeName}</Whole> și <Whole>{peerName}</Whole>.
          </Trans>
        </p>
        {mode === 'distribution' ? (
          <p>
            <StripsNote series={series} years={years} />
          </p>
        ) : null}
        {mode === 'lines' ? (
          <p>
            <Trans>Liniile subțiri sunt celelalte state UE.</Trans>{' '}
            {hasUnion ? (
              <Trans>
                Linia punctată reprezintă <Whole>UE-27</Whole>.
              </Trans>
            ) : null}
          </p>
        ) : null}
        {flags.length > 0 ? (
          <p className="text-muted-foreground">
            <Trans>Marcaje Eurostat</Trans>: {flags.map((flag) => `${flag} = ${flagLabel(flag)}`).join(' · ')}
          </p>
        ) : null}
      </PopoverContent>
    </Popover>
  )
}

type PlotProps = Omit<Props, 'choice' | 'onChoice'> & {
  readonly mode: Choice
  readonly years: readonly number[]
  /** The other places that the wider modes draw. */
  readonly behind: readonly string[]
  /** Print each year's flags under it. */
  readonly flagged: boolean
}

/** The year under the mouse. Once closed, its tooltip stays closed until the pointer reaches another year. */
type Hover = { readonly year: number; readonly open: boolean }

const closed = (hover: Hover | null): Hover | null => (hover?.open ? { ...hover, open: false } : hover)

function Plot({ series, peer, metric, year, onYear, mode, years, behind, flagged }: PlotProps) {
  const [hover, setHover] = useState<Hover | null>(null)
  // The series can change under a still pointer, and the new one may not have the year.
  const previewed = hover?.open && years.includes(hover.year) ? hover.year : null
  const isPreviewing = previewed !== null
  // The mouse can rest on the plot while the focus is elsewhere, so Escape is heard on the whole page.
  useEffect(() => {
    if (!isPreviewing) return
    const onEscape = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') setHover(closed)
    }
    document.addEventListener('keydown', onEscape)
    return () => document.removeEventListener('keydown', onEscape)
  }, [isPreviewing])

  const own = homeOf(series)
  const last = years.length - 1
  const [first, final] = [years[0], years[last]]
  // A year without any value still takes its space.
  const step = (1 - 2 * SIDE) / Math.max(final - first, 1)
  const x = (item: number) => (last === 0 ? 0.5 : SIDE + step * (item - first))
  const line = (geo: string) => years.map((item) => getPoint(series, geo, item))
  const home = line(own)
  const other = line(peer)
  // The two lines alone fill the height; with the other states behind them, the scale fits every state.
  const scale = scaleOf([...home, ...other, ...(mode === 'pair' ? [] : behind.flatMap(line))])
  const strokes = { x, y: scale.y }
  // A value between two gaps belongs to no line: it gets the same dot as in the pair.
  const lonely = new Set(
    [...segmentsOf(home), ...segmentsOf(other)].flatMap((run) => (run.length === 1 ? run.map(keyOf) : []))
  )
  const isDotted = mode === 'pair' && !isDense(years)

  const yearAt = (event: { clientX: number; currentTarget: HTMLElement }) => {
    const { left, width } = event.currentTarget.getBoundingClientRect()
    const along = ((event.clientX - left) / width - SIDE) / (1 - 2 * SIDE)
    const wanted = first + clamp(along) * (final - first)
    return years.reduce(
      (nearest, item) => (Math.abs(item - wanted) < Math.abs(nearest - wanted) ? item : nearest),
      first
    )
  }
  const onMove = (event: PointerEvent<HTMLDivElement>) => {
    // A tap selects at once, so only the mouse previews.
    if (event.pointerType !== 'mouse') return
    const next = yearAt(event)
    setHover((current) => (current?.year === next ? current : { year: next, open: true }))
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
      ...(isDense(years) ? { PageDown: from - 10, PageUp: from + 10 } : {}),
    }
    const target = targets[event.key]
    if (target === undefined) return
    event.preventDefault()
    setHover(closed)
    const next = years[clamp(target, 0, last)]
    if (next !== undefined && next !== year) onYear(next)
  }

  const describe = (geo: string) => {
    const { value, flag } = getPoint(series, geo, year)
    const text = value === null ? t`fără valoare` : metric.format(value)
    return `${metric.placeName(geo)}: ${text}${flag ? ` (${flagLabel(flag)})` : ''}`
  }
  const flagsAt = (item: number) =>
    [
      ...new Set([getPoint(series, own, item), getPoint(series, peer, item)].flatMap(({ flag }) => lettersOf(flag))),
    ].join('')

  return (
    // The right margin belongs to the two labels: no line reaches it.
    <div className={cn('pr-24', scale.ticks.some((tick) => metric.formatShort(tick).length > 6) ? 'pl-16' : 'pl-12')}>
      <div className="@container/plot">
        <div
          role="slider"
          tabIndex={0}
          aria-label={metric.isAnnual ? t`Anul selectat` : t`Perioada selectată`}
          aria-valuemin={first}
          aria-valuemax={final}
          aria-valuenow={year}
          aria-valuetext={`${metric.periodName(year)}. ${describe(own)}. ${describe(peer)}.`}
          onKeyDown={onKey}
          onPointerMove={onMove}
          onPointerLeave={() => setHover(null)}
          onClick={(event) => {
            setHover(closed)
            onYear(yearAt(event))
          }}
          className="cursor-pointer touch-pan-y select-none rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          {/* The margin's labels are spaced for the lower of the two heights: see `PLOT_HEIGHT`. */}
          <div className="relative h-72 @3xl/graphic:h-88">
            {scale.ticks.map((tick) => (
              <div
                key={tick}
                className={cn('absolute inset-x-0 border-t', tick === 0 && 'border-foreground/40')}
                style={{ top: percent(scale.y(tick)) }}
              >
                <span className="absolute right-full -translate-y-1/2 whitespace-nowrap pr-2 text-xs tabular-nums text-muted-foreground">
                  {metric.formatShort(tick)}
                </span>
              </div>
            ))}
            {previewed === null ? null : (
              <span
                className="absolute inset-y-0 border-l border-foreground/20"
                style={{ left: percent(x(previewed)) }}
                aria-hidden="true"
              />
            )}

            <svg
              viewBox="0 0 1000 1000"
              preserveAspectRatio="none"
              className="absolute inset-0 size-full overflow-hidden"
              aria-hidden="true"
            >
              {mode === 'distribution' ? (
                <Strips series={series} years={years} shown={year} step={step} {...strokes} />
              ) : null}
              {mode === 'lines'
                ? behind.map((geo) => (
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
              <Line points={other} {...strokes} className="stroke-chart-2" width={2} />
              <Line points={home} {...strokes} className="stroke-primary" width={3} />
            </svg>

            <Levels home={home} other={other} year={year} {...strokes} />
            {[...other, ...home].map((point) =>
              isDotted || [year, previewed].includes(point.year) || lonely.has(keyOf(point)) ? (
                <Dot
                  key={keyOf(point)}
                  point={point}
                  own={point.geo === own}
                  {...strokes}
                  active={point.year === year}
                />
              ) : null
            )}
            <Margin series={series} peer={peer} metric={metric} year={year} y={scale.y} />
            {previewed === null ? null : (
              <YearTooltip series={series} peer={peer} metric={metric} year={previewed} {...strokes} />
            )}
          </div>

          <PeriodAxis years={years} year={year} previewed={previewed} metric={metric} x={x} />
          {flagged ? <FlagRow years={years} x={x} flagsAt={flagsAt} /> : null}
        </div>
      </div>
    </div>
  )
}
