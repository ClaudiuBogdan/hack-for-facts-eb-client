import type { ReactNode } from 'react'
import { t } from '@lingui/core/macro'
import { ChartLine, ChevronDown, ChevronLeft, ChevronRight, Map as MapIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import type { View } from '../explorer.state'

type PickerProps = {
  readonly label: string
  readonly value: string
  readonly onChange: (value: string) => void
  /** The options. */
  readonly children: ReactNode
  /** What is seen: the native list lies over it. */
  readonly face: ReactNode
  readonly className?: string
}

/** A native list laid over a drawn control, so a long title can wrap and the system picker still opens. */
export function Picker({ label, value, onChange, children, face, className }: PickerProps) {
  return (
    <div
      className={cn(
        'group relative min-w-0 rounded-md has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring',
        className
      )}
    >
      {face}
      <select
        aria-label={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="absolute inset-0 size-full cursor-pointer appearance-none bg-background text-base text-foreground opacity-0"
      >
        {children}
      </select>
    </div>
  )
}

type SwitchProps = {
  readonly view: View
  readonly onView: (view: View) => void
  /** The pointer or the focus reached the map's button: its code can start loading. */
  readonly onApproachMap: () => void
}

/** The same data as lines over the years or as a map of one year. */
export function ViewSwitch({ view, onView, onApproachMap }: SwitchProps) {
  const options = [
    { id: 'chart', label: t`Grafic`, Icon: ChartLine, onApproach: undefined },
    { id: 'map', label: t`Hartă`, Icon: MapIcon, onApproach: onApproachMap },
  ] as const
  return (
    <div
      role="group"
      aria-label={t`Mod de afișare`}
      className="flex h-11 gap-0.5 rounded-md bg-muted p-1 @3xl/comparison:h-10"
    >
      {options.map(({ id, label, Icon, onApproach }) => (
        <Button
          key={id}
          type="button"
          variant="ghost"
          aria-pressed={view === id}
          onClick={() => onView(id)}
          onPointerEnter={onApproach}
          onFocus={onApproach}
          className={cn(
            'h-full gap-1.5 rounded-sm px-2.5 text-sm @max-[23rem]/comparison:px-1.5',
            view === id ? 'bg-background text-primary shadow-sm' : 'text-muted-foreground'
          )}
        >
          <Icon className="size-4 @max-[23rem]/comparison:hidden" aria-hidden="true" />
          {label}
        </Button>
      ))}
    </div>
  )
}

type YearProps = {
  readonly year: number
  readonly years: readonly number[]
  readonly onYear: (year: number) => void
}

/** The one year control of the page, for the chart and the map: a step either way, or any year from the list. */
export function YearControl({ year, years, onYear }: YearProps) {
  const at = years.indexOf(year)
  return (
    <div
      role="group"
      aria-label={t`Anul`}
      className="flex h-11 items-stretch rounded-md border @3xl/comparison:h-10"
    >
      <Step target={years[at - 1]} back onYear={onYear} />
      <Picker
        label={t`Alege anul`}
        value={String(year)}
        onChange={(value) => onYear(Number(value))}
        face={
          <span
            className="flex h-full items-center gap-1 px-1 text-sm font-semibold tabular-nums group-hover:text-primary"
            aria-hidden="true"
          >
            {year}
            <ChevronDown className="size-3.5 text-muted-foreground" />
          </span>
        }
      >
        {[...years].reverse().map((item) => (
          <option key={item} value={item}>
            {item}
          </option>
        ))}
      </Picker>
      <Step target={years[at + 1]} onYear={onYear} />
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
      variant="ghost"
      size="icon"
      aria-label={label}
      aria-disabled={target === undefined}
      onClick={() => {
        if (target !== undefined) onYear(target)
      }}
      className={cn('h-full w-11', target === undefined && 'cursor-default opacity-40')}
    >
      <Icon className="size-4" aria-hidden="true" />
    </Button>
  )
}
