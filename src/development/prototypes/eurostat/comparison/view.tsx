import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { ChartLine, ChevronLeft, ChevronRight, Map as MapIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { getPoint, getYears, type Series } from '@/features/eurostat/model'
import { cn } from '@/lib/utils'
import { HOME, differenceUnitShort, isBreak, signedNumber } from '../chart/math'
import { countryName, flagLabel, type Metric } from '../labels'
import type { View } from '../explorer.state'
import { Whole } from './whole'

type SwitchProps = { readonly view: View; readonly onView: (view: View) => void }

/** The same data as lines over the years or as a map of one year. */
export function ViewSwitch({ view, onView }: SwitchProps) {
  const options = [
    { id: 'chart', label: t`Grafic`, Icon: ChartLine },
    { id: 'map', label: t`Hartă`, Icon: MapIcon },
  ] as const
  return (
    <div
      role="group"
      aria-label={t`Mod de afișare`}
      className="col-span-full flex h-11 gap-0.5 rounded-md bg-muted p-1 @[22rem]/comparison:col-span-1"
    >
      {options.map(({ id, label, Icon }) => (
        <Button
          key={id}
          type="button"
          variant="ghost"
          aria-pressed={view === id}
          onClick={() => onView(id)}
          className={cn(
            'h-full flex-1 gap-1.5 rounded-sm px-1.5 text-xs @xl/comparison:px-2.5 @5xl/comparison:px-3 @5xl/comparison:text-sm',
            view === id
              ? 'bg-background font-semibold text-primary shadow-sm'
              : 'font-normal text-muted-foreground'
          )}
        >
          <Icon className="size-4 @[22rem]/comparison:hidden @xl/comparison:block" aria-hidden="true" />
          {label}
        </Button>
      ))}
    </div>
  )
}

type StepperProps = {
  readonly series: Series
  readonly peer: string
  readonly metric: Metric
  readonly year: number
  readonly years: readonly number[]
  readonly onYear: (year: number) => void
}

/** Steps the map through the years. On a narrow page the map prints the annual change itself, below its tiles. */
export function YearStepper({ series, peer, metric, year, years, onYear }: StepperProps) {
  const at = years.indexOf(year)
  return (
    <div className="mb-2 flex flex-wrap items-center justify-between gap-x-6 gap-y-1 @3xl/comparison:mb-4 @3xl/comparison:border-b @3xl/comparison:pb-3">
      <div role="group" aria-label={t`Schimbă anul hărții`} className="flex items-center tabular-nums">
        <Step target={years[at - 1]} back onYear={onYear} />
        {/* Not announced here: the answer beside the map already says the year and its values. */}
        <span className="w-16 text-center text-lg font-semibold">{year}</span>
        <Step target={years[at + 1]} onYear={onYear} />
      </div>
      <YearChange
        series={series}
        peer={peer}
        metric={metric}
        year={year}
        className="hidden @3xl/comparison:flex"
      />
    </div>
  )
}

type ChangeProps = Pick<StepperProps, 'series' | 'peer' | 'metric' | 'year'> & {
  /** Sets the display: the page holds two copies, and CSS shows one. */
  readonly className: string
}

/** How much Romania and the peer moved since the year before. Nothing where neither can be compared. */
export function YearChange({ series, peer, metric, year, className }: ChangeProps) {
  const years = getYears(series)
  const previous = years[years.indexOf(year) - 1]
  if (previous === undefined) return null

  const changes = [HOME, peer].map((geo) => {
    const now = getPoint(series, geo, year)
    const before = getPoint(series, geo, previous)
    // A missing value or a break in the series leaves nothing to subtract.
    const change =
      now.value === null || before.value === null || isBreak(now)
        ? null
        : `${signedNumber(Number((now.value - before.value).toFixed(6)))} ${differenceUnitShort(metric.id)}`
    // The flag does not prove a break, so the figure stays and carries the caveat.
    const redefined = change !== null && now.flag.includes('d') !== before.flag.includes('d')
    return { geo, change, redefined }
  })
  if (changes.every(({ change }) => change === null)) return null

  return (
    <p className={cn('flex-wrap gap-x-4 gap-y-0.5 text-sm tabular-nums', className)}>
      <span className="basis-full text-xs text-muted-foreground @3xl/comparison:basis-auto @3xl/comparison:text-sm">
        <Trans>Față de {previous}</Trans>
      </span>
      {changes.map(({ geo, change, redefined }) => (
        <span key={geo} className={geo === HOME ? 'text-primary' : undefined}>
          <PairMark own={geo === HOME} className="mr-1.5 inline-block size-2.5 @3xl/comparison:hidden" />
          <Whole>{countryName(geo)}</Whole>{' '}
          <span className="whitespace-nowrap font-semibold">{change ?? t`necomparabil`}</span>
          {redefined ? <span className="text-xs text-muted-foreground"> ({flagLabel('d')})</span> : null}
        </span>
      ))}
    </p>
  )
}

/** The mark of the two places compared: filled for Romania, hollow for the peer. */
export function PairMark({ own, className }: { readonly own: boolean; readonly className: string }) {
  return (
    <span
      className={cn('rounded-full border-2 border-current', own && 'bg-current', className)}
      aria-hidden="true"
    />
  )
}

type StepProps = {
  readonly target: number | undefined
  readonly back?: boolean
  readonly onYear: (year: number) => void
}

/** The button names the year it opens. At an end of the series it stays in place, so the focus is not lost. */
function Step({ target, back = false, onYear }: StepProps) {
  const Icon = back ? ChevronLeft : ChevronRight
  const label =
    target === undefined
      ? back
        ? t`Nu există un an anterior`
        : t`Nu există un an următor`
      : back
        ? t`Anul anterior, ${target}`
        : t`Anul următor, ${target}`
  return (
    <Button
      type="button"
      variant="outline"
      aria-label={label}
      aria-disabled={target === undefined}
      onClick={() => {
        if (target !== undefined) onYear(target)
      }}
      className={cn(
        'h-11 w-20 gap-1 px-2 font-normal @5xl/comparison:h-9',
        !back && 'flex-row-reverse',
        target === undefined && 'cursor-default opacity-40'
      )}
    >
      <Icon className="size-4" aria-hidden="true" />
      {target}
    </Button>
  )
}
