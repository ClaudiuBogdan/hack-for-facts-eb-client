import type { I18n } from '@lingui/core'
import { t } from '@lingui/core/macro'
import { useLingui } from '@lingui/react'
import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Picker } from '@/features/eurostat/explorer/comparison/view'
import { cn } from '@/lib/utils'
import type { Loaded } from '../series'
import { formatPeriod, yearSpan, type YearRange } from './periods'

interface PeriodProps {
  readonly periods: readonly string[]
  readonly period: string
  readonly onPeriod: (period: string) => void
}

/** „oct. 2026", „31 oct. 2026". A period without a month is as short as it gets. */
function compactPeriod(i18n: I18n, period: string): string {
  const [, year, month, day] = /^(\d{4})-(\d{2})(?:-(\d{2}))?$/u.exec(period) ?? []
  const date = new Date(`${year}-${month}-${day ?? '01'}T00:00:00Z`)
  if (Number.isNaN(date.getTime())) return formatPeriod(i18n, period)
  return i18n.date(date, { day: day ? 'numeric' : undefined, month: 'short', year: 'numeric', timeZone: 'UTC' })
}

/** The period read above the chart, on the map and in the list of places: a step either way, or any from the list. */
export function PeriodControl({ periods, period, onPeriod }: PeriodProps) {
  const { i18n } = useLingui()
  const at = periods.indexOf(period)
  const label = t`Perioadă`
  const step = (target: string | undefined, name: string, Icon: typeof ChevronLeft) => (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      aria-label={target === undefined ? name : `${name}, ${formatPeriod(i18n, target)}`}
      // Kept in place at an end of the series, so the focus is not lost.
      aria-disabled={target === undefined}
      onClick={() => {
        if (target !== undefined) onPeriod(target)
      }}
      className={cn('h-full w-11 rounded-none', target === undefined && 'cursor-default opacity-40')}
    >
      <Icon className="size-4" aria-hidden="true" />
    </Button>
  )
  return (
    <div
      role="group"
      aria-label={label}
      className="flex h-11 items-stretch border border-foreground/25 @3xl/comparison:h-10"
    >
      {step(periods[at - 1], t`Perioada anterioară`, ChevronLeft)}
      <Picker
        label={t`Alege o valoare pentru: ${label}`}
        value={period}
        onChange={onPeriod}
        face={
          <span
            className="flex h-full items-center gap-1 px-1 text-sm font-semibold whitespace-nowrap tabular-nums group-hover:text-primary"
            aria-hidden="true"
          >
            {/* On a phone the whole month would push the view to a line of its own. The list keeps the full names. */}
            <span className="@md/comparison:hidden">{compactPeriod(i18n, period)}</span>
            <span className="hidden @md/comparison:inline">{formatPeriod(i18n, period)}</span>
            <ChevronDown className="size-3.5 text-muted-foreground" />
          </span>
        }
      >
        {[...periods].reverse().map((item) => (
          <option key={item} value={item}>
            {formatPeriod(i18n, item)}
          </option>
        ))}
      </Picker>
      {step(periods[at + 1], t`Perioada următoare`, ChevronRight)}
    </div>
  )
}

interface RangeProps {
  readonly dataset: Loaded
  readonly range: YearRange
  readonly onRange: (range: YearRange) => void
}

/** The years that are read. Nothing to choose when the dataset has one year. */
export function RangeControl({ dataset, range, onRange }: RangeProps) {
  const span = yearSpan(dataset)
  if (span === null || span.first === span.last) return null
  const from = range.from ?? span.first
  const to = range.to ?? span.last
  const years = Array.from({ length: span.last - span.first + 1 }, (_, index) => span.last - index)
  return (
    <div className="flex items-center gap-4 text-sm">
      <YearList
        label={t`De la`}
        value={from}
        years={years.filter((year) => year <= to)}
        onYear={(year) => onRange({ from: year, to })}
      />
      <YearList
        label={t`Până la`}
        value={to}
        years={years.filter((year) => year >= from)}
        onYear={(year) => onRange({ from, to: year })}
      />
    </div>
  )
}

interface YearListProps {
  readonly label: string
  readonly value: number
  readonly years: readonly number[]
  readonly onYear: (year: number) => void
}

function YearList({ label, value, years, onYear }: YearListProps) {
  return (
    <Picker
      label={label}
      value={String(value)}
      onChange={(next) => onYear(Number(next))}
      face={
        <span className="flex h-11 items-center gap-1 group-hover:text-primary" aria-hidden="true">
          <span className="text-muted-foreground">{label}</span>
          <span className="font-medium tabular-nums">{value}</span>
          <ChevronDown className="size-3.5 text-muted-foreground" />
        </span>
      }
    >
      {years.map((year) => (
        <option key={year} value={year}>
          {year}
        </option>
      ))}
    </Picker>
  )
}
