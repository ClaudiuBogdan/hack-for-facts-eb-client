import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { ChartLine, ChevronLeft, ChevronRight, Map as MapIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { getPoint, type Series } from '@/features/eurostat/model'
import { cn } from '@/lib/utils'
import { HOME, differenceUnitShort, isBreak, signedNumber } from '../chart/math'
import { countryName, type Metric } from '../labels'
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

/** Steps the map through the years, and says how much both compared places moved since the year before. */
export function YearStepper({ series, peer, metric, year, years, onYear }: StepperProps) {
  const at = years.indexOf(year)
  const previous = years[at - 1]
  const next = years[at + 1]

  /** The change since the year before; null where a value is missing or a break makes the two not comparable. */
  const changeOf = (geo: string) => {
    if (previous === undefined) return null
    const now = getPoint(series, geo, year)
    const before = getPoint(series, geo, previous).value
    if (now.value === null || before === null || isBreak(now)) return null
    return `${signedNumber(Number((now.value - before).toFixed(6)))} ${differenceUnitShort(metric.id)}`
  }

  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-1 border-b pb-3">
      <div role="group" aria-label={t`Schimbă anul hărții`} className="flex items-center tabular-nums">
        <Step target={previous} back onYear={onYear} />
        {/* Not announced here: the answer beside the map already says the year and its values. */}
        <span className="w-16 text-center text-lg font-semibold">{year}</span>
        <Step target={next} onYear={onYear} />
      </div>
      {previous === undefined || (changeOf(HOME) === null && changeOf(peer) === null) ? null : (
        <p className="flex flex-wrap gap-x-4 text-sm tabular-nums">
          <span className="basis-full text-xs text-muted-foreground @3xl/comparison:basis-auto @3xl/comparison:text-sm">
            <Trans>Față de {previous}</Trans>
          </span>
          {[HOME, peer].map((geo) => (
            <span key={geo} className={geo === HOME ? 'text-primary' : undefined}>
              <Whole>{countryName(geo)}</Whole>{' '}
              <span className="whitespace-nowrap font-semibold">{changeOf(geo) ?? t`necomparabil`}</span>
            </span>
          ))}
        </p>
      )}
    </div>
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
