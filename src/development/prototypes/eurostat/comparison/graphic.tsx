import { useEffect, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { CircleHelp } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { EU, MEMBERS, getPoint, getYears, type Observation, type Series } from '@/features/eurostat/model'
import { cn } from '@/lib/utils'
import { HOME, isBreak, percent, segmentsOf } from '../chart/math'
import { countryName, flagLabel, formatValue, type Metric } from '../labels'
import { Strips, StripsNote } from './distribution'
import { Dot, Gap, Levels, Line, Margin } from './plot-marks'
import { clamp, scaleOf } from './scale'
import { Whole } from './whole'
import { YearTooltip } from './year-tooltip'

/** What stands behind Romania and the peer: nothing, every state's line, or each year's spread of values. */
const CHOICES = ['pair', 'lines', 'distribution'] as const
export type Choice = (typeof CHOICES)[number]

type Props = {
  readonly series: Series
  readonly peer: string
  readonly metric: Metric
  /** The selected year. */
  readonly year: number
  readonly onYear: (year: number) => void
  /** `null` until the reader chooses: the two lines alone. */
  readonly choice: Choice | null
  readonly onChoice: (choice: Choice) => void
}

/** Room at each side of the plot, so the first and last points are whole. */
const SIDE = 0.035

/** Eurostat joins flags in one string (`bp`). */
const lettersOf = (flag: string): readonly string[] => [...flag.replace(/[\s,]/gu, '')]

const keyOf = ({ geo, year }: Observation) => `${geo}-${year}`

/** Romania and the peer over the years. The other states appear behind them only when asked for. */
export function Graphic(props: Props) {
  const { series, peer, choice, onChoice } = props
  const mode = choice ?? 'pair'
  const years = getYears(series)
  const reported = series.observations.filter(
    ({ geo, value }) => (geo === HOME || geo === peer) && value !== null
  )

  if (reported.length === 0) {
    return (
      <p className="flex h-64 items-center justify-center border-y text-sm text-muted-foreground">
        <Trans>Eurostat nu are valori pentru această comparație.</Trans>
      </p>
    )
  }

  const flags = [...new Set(reported.flatMap(({ flag }) => lettersOf(flag)))].sort()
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
          const picked = CHOICES.find((option) => option === value)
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
            {years[0]}–{years[years.length - 1]}
          </h2>
          <div className="-mr-2 flex flex-1 items-center justify-between @md/graphic:flex-none @md/graphic:gap-2">
            <ModeTabs />
            <Guide series={series} peer={peer} mode={mode} years={years} flags={flags} />
          </div>
        </div>

        {/* Only the open panel mounts its plot. The slider inside takes the focus, so the panel is not a second stop. */}
        {CHOICES.map((value) => (
          <TabsContent key={value} value={value} tabIndex={undefined} className="mt-0">
            <Plot {...props} mode={value} years={years} flagged={flags.length > 0} />
          </TabsContent>
        ))}
      </Tabs>

      {isInterrupted([HOME, peer]) ? (
        <p className="mt-2 text-xs text-muted-foreground @3xl/graphic:pl-12">
          <Trans>
            O ruptură de serie întrerupe linia. Valorile de o parte și de alta nu sunt direct comparabile.
          </Trans>
        </p>
      ) : mode !== 'pair' && isInterrupted([...MEMBERS, EU]) ? (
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
function ModeTabs() {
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
      {CHOICES.map((value) => (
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
  readonly series: Series
  readonly peer: string
  readonly mode: Choice
  readonly years: readonly number[]
  readonly flags: readonly string[]
}

/** How to read what is drawn now, and nothing about what is not. */
function Guide({ series, peer, mode, years, flags }: GuideProps) {
  const peerName = countryName(peer)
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
      <PopoverContent
        align="end"
        aria-label={t`Cum se citește graficul`}
        className="space-y-2 text-sm leading-relaxed"
      >
        <p>
          <Trans>
            Zona albastră arată diferența dintre România și <Whole>{peerName}</Whole>.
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
            {peer === EU ? null : (
              <Trans>
                Linia punctată reprezintă <Whole>UE-27</Whole>.
              </Trans>
            )}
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
  readonly flagged: boolean
}

/** The year under the mouse. Once closed, its tooltip stays closed until the pointer reaches another year. */
type Hover = { readonly year: number; readonly open: boolean }

const closed = (hover: Hover | null): Hover | null => (hover?.open ? { ...hover, open: false } : hover)

function Plot({ series, peer, metric, year, onYear, mode, years, flagged }: PlotProps) {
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

  const last = years.length - 1
  const step = (1 - 2 * SIDE) / Math.max(last, 1)
  const x = (item: number) => (last === 0 ? 0.5 : SIDE + step * years.indexOf(item))
  const line = (geo: string) => years.map((item) => getPoint(series, geo, item))
  const home = line(HOME)
  const other = line(peer)
  // The two lines alone fill the height; with the other states behind them, the scale fits every state.
  const scale = scaleOf(mode === 'pair' ? [...home, ...other] : series.observations)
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
                  {formatValue(tick, metric.id)}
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
                ? [...MEMBERS, EU]
                    .filter((geo) => geo !== HOME && geo !== peer)
                    .map((geo) => (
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
              mode === 'pair' || [year, previewed].includes(point.year) || lonely.has(keyOf(point)) ? (
                <Dot key={keyOf(point)} point={point} {...strokes} active={point.year === year} />
              ) : null
            )}
            <Margin series={series} peer={peer} metric={metric} year={year} y={scale.y} />
            {previewed === null ? null : (
              <YearTooltip series={series} peer={peer} metric={metric} year={previewed} {...strokes} />
            )}
          </div>

          <div className="relative mt-2 h-6 text-xs tabular-nums" aria-hidden="true">
            {years.map((item, index) => (
              <span
                key={item}
                className={cn(
                  'absolute -translate-x-1/2 rounded-sm px-1 py-0.5',
                  item === year ? 'bg-muted font-semibold text-foreground' : 'text-muted-foreground',
                  item === previewed && 'text-foreground',
                  // At phone widths, keep the endpoints and midpoint clear of the active year.
                  item !== year &&
                    (![0, Math.round(last / 2), last].includes(index) || Math.abs(item - year) < 3) &&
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
