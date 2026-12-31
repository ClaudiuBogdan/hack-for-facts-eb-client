import type { KeyboardEvent, PointerEvent } from 'react'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { ChevronDown, CircleHelp } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { EU, MEMBERS, getPoint, getYears, type Observation, type Series } from '@/features/eurostat/model'
import { cn } from '@/lib/utils'
import { HOME, isBreak, percent, segmentsOf } from '../chart/math'
import { countryName, flagLabel, formatValue, type Metric } from '../labels'
import { Strips, StripsNote } from './distribution'
import { Dot, Gap, Levels, Line, Margin } from './plot-marks'
import { clamp, scaleOf } from './scale'
import { Whole } from './whole'

/** What stands behind Romania and the peer: nothing, every state's line, or each year's spread of values. */
const CHOICES = ['pair', 'lines', 'distribution'] as const
export type Choice = (typeof CHOICES)[number]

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
      <div className="flex items-center justify-between gap-3">
        <h2
          id="eurostat-trend"
          className="whitespace-nowrap text-sm font-medium tabular-nums text-muted-foreground"
        >
          <span className="sr-only">
            <Trans>Evoluție</Trans>{' '}
          </span>
          {years[0]}–{years[years.length - 1]}
        </h2>
        <div className="-mr-2 flex shrink-0 items-center">
          <ContextMenu mode={mode} onChoice={onChoice} />
          <Guide series={series} peer={peer} mode={mode} years={years} flags={flags} />
        </div>
      </div>

      <Plot {...props} mode={mode} years={years} flagged={flags.length > 0} />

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

type ContextProps = { readonly mode: Choice; readonly onChoice: (choice: Choice) => void }

/** The one choice of the chart: what the other states add to the two lines. */
function ContextMenu({ mode, onChoice }: ContextProps) {
  const labels: Record<Choice, string> = {
    pair: t`Ascunse`,
    lines: t`Linii`,
    distribution: t`Distribuție`,
  }
  const current = labels[mode]
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          aria-label={t`Alte state: ${current}`}
          className="h-11 gap-1 px-2 text-xs font-normal text-muted-foreground @3xl/graphic:h-9"
        >
          {mode === 'pair' ? (
            <Trans>Alte state</Trans>
          ) : (
            <>
              {/* On a tight width the choice stands alone; the button's name still says it in full. */}
              <span className="hidden @md/graphic:inline">
                <Trans>Alte state</Trans>:
              </span>
              <span className="font-medium text-foreground">{current}</span>
            </>
          )}
          <ChevronDown className="size-4" aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuRadioGroup
          value={mode}
          onValueChange={(value) => {
            const picked = CHOICES.find((option) => option === value)
            if (picked) onChoice(picked)
          }}
        >
          {CHOICES.map((value) => (
            <DropdownMenuRadioItem key={value} value={value} className="min-h-11 pr-4 sm:min-h-9">
              {labels[value]}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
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

function Plot({ series, peer, metric, year, shown, onYear, onHover, mode, years, flagged }: PlotProps) {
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

            <Levels home={home} other={other} year={shown} {...strokes} />
            {[...other, ...home].map((point) =>
              mode === 'pair' || point.year === shown || lonely.has(keyOf(point)) ? (
                <Dot key={keyOf(point)} point={point} {...strokes} active={point.year === shown} />
              ) : null
            )}
            <Margin series={series} peer={peer} metric={metric} year={shown} y={scale.y} />
          </div>

          <div className="relative mt-2 h-6 text-xs tabular-nums" aria-hidden="true">
            {years.map((item, index) => (
              <span
                key={item}
                className={cn(
                  'absolute -translate-x-1/2 rounded-sm px-1 py-0.5',
                  item === shown ? 'bg-muted font-semibold text-foreground' : 'text-muted-foreground',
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
