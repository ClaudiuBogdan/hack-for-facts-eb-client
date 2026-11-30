import { useState, type ReactNode } from 'react'
import { t } from '@lingui/core/macro'
import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react'
import { IndicatorToggle } from '@/components/landing-skin/indicator-toggle'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { cn } from '@/lib/utils'
import { POPULATIONS, type Period, type Query } from '../../lib/analytics-model'
import { monthText } from '../../lib/home-format'
import type { Answer } from '../../hooks/use-procurement-analytics'
import { MENU_FIRST_YEAR, menuYears, monthPeriod, pad, quarterMonths, samePeriod, stepOf, type PeriodStep } from '../../lib/analytics-period-steps'

/**
 * The analytics period, picked as the national budget's analysis picks its own (owner, 30 November 2026: „fix the
 * header on procurement; check the national budget and private companies analytics design"): one bordered menu,
 * „Perioada: …", first under the headline, opening on three steps — a year (or the last twelve months), a quarter,
 * a month from 1 January or alone. Every choice is one of the page's own periods: a quarter and a month are months
 * from–to. Months past the data are dimmed. Any other run of months is the filter panel's (De la, Până la).
 */

const PICK = 'border px-1 py-1.5 text-sm tabular-nums hover:bg-muted disabled:cursor-not-allowed disabled:opacity-40'

export function PeriodMenu({
  query,
  answer,
  onChange,
  onFilters,
  triggerClassName,
  label,
}: {
  readonly query: Query
  readonly answer: Answer
  readonly onChange: (query: Query) => void
  /** Opens the filter panel, where any run of months is picked. */
  readonly onFilters: () => void
  readonly triggerClassName: string
  /** The trigger's words: „Perioada: …". */
  readonly label: ReactNode
}) {
  const cutoff = answer.cutoff ? answer.cutoff[POPULATIONS[query.tip].cutoff] : null
  // Before the data's month is read, nothing past this month.
  const now = new Date()
  const last = cutoff ?? `${now.getFullYear()}-${pad(now.getMonth() + 1)}`
  const lastYear = Number(last.slice(0, 4))
  const firstYear = Math.min(MENU_FIRST_YEAR, query.period.kind === 'months' ? Number(query.period.from.slice(0, 4)) : MENU_FIRST_YEAR)
  const [open, setOpen] = useState(false)
  const [where, setWhere] = useState(() => stepOf(query.period, lastYear))
  const { step, year, fromJanuary } = where
  const set = (patch: Partial<typeof where>) => setWhere((current) => ({ ...current, ...patch }))
  const toggle = (next: boolean) => {
    if (next) setWhere(stepOf(query.period, lastYear))
    setOpen(next)
  }
  const choose = (period: Period) => {
    setOpen(false)
    onChange({ ...query, period })
  }
  const marked = (period: Period) => samePeriod(query.period, period) && 'border-primary font-semibold'
  const yearNav = (
    <div className="mt-2 flex items-center justify-between px-1">
      <button
        type="button"
        disabled={year <= firstYear}
        onClick={() => set({ year: year - 1 })}
        className="inline-flex size-8 items-center justify-center border hover:bg-muted disabled:opacity-40"
        aria-label={t`Anul dinainte`}
      >
        <ChevronLeft className="size-4" aria-hidden="true" />
      </button>
      <span className="text-sm font-semibold tabular-nums">{year}</span>
      <button
        type="button"
        disabled={year >= lastYear}
        onClick={() => set({ year: year + 1 })}
        className="inline-flex size-8 items-center justify-center border hover:bg-muted disabled:opacity-40"
        aria-label={t`Anul următor`}
      >
        <ChevronRight className="size-4" aria-hidden="true" />
      </button>
    </div>
  )
  return (
    <Popover open={open} onOpenChange={toggle}>
      <PopoverTrigger className={triggerClassName}>
        {label}
        <ChevronDown className="size-3.5 shrink-0" aria-hidden="true" />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-80 max-w-[calc(100vw-2rem)] p-2">
        <IndicatorToggle<PeriodStep>
          label={t`Pasul`}
          value={step}
          onChange={(next) => set({ step: next })}
          options={[
            { key: 'an', label: t`An` },
            { key: 'trimestru', label: t`Trimestru` },
            { key: 'luna', label: t`Lună` },
          ]}
          className="w-full [&>button]:flex-1"
        />
        {step === 'an' ? (
          <div className="mt-2 grid grid-cols-4 gap-1 px-1">
            <button type="button" onClick={() => choose({ kind: 'recent' })} className={cn(PICK, 'col-span-2', marked({ kind: 'recent' }))}>
              {t`Ultimele 12 luni`}
            </button>
            {menuYears(lastYear, query.period).map((value) => (
              <button key={value} type="button" onClick={() => choose({ kind: 'year', year: value })} className={cn(PICK, marked({ kind: 'year', year: value }))}>
                {value}
              </button>
            ))}
          </div>
        ) : step === 'trimestru' ? (
          <>
            {yearNav}
            <div className="mt-2 grid grid-cols-4 gap-1 px-1">
              {[1, 2, 3, 4].map((quarter) => {
                const months = quarterMonths(year, quarter)
                const period: Period = { kind: 'months', ...months }
                return (
                  <button key={quarter} type="button" disabled={months.to > last} onClick={() => choose(period)} className={cn(PICK, marked(period))}>
                    {t({ message: `T${quarter}`, comment: 'A quarter in the period menu: its number' })}
                  </button>
                )
              })}
            </div>
          </>
        ) : (
          <>
            {yearNav}
            <div className="mt-2 grid grid-cols-4 gap-1 px-1">
              {Array.from({ length: 12 }, (_, index) => {
                const month = `${year}-${pad(index + 1)}`
                const period = monthPeriod(month, fromJanuary)
                return (
                  <button key={month} type="button" disabled={month > last} onClick={() => choose(period)} className={cn(PICK, marked(period))}>
                    {monthText(month).split(' ')[0]?.slice(0, 3)}
                  </button>
                )
              })}
            </div>
            <div className="mt-2 grid grid-cols-2 gap-1 px-1">
              {[true, false].map((value) => (
                <button
                  key={String(value)}
                  type="button"
                  aria-pressed={fromJanuary === value}
                  onClick={() => set({ fromJanuary: value })}
                  className={cn(PICK, 'text-xs', fromJanuary === value && 'border-primary font-semibold')}
                >
                  {value ? t`De la 1 ianuarie` : t`Doar luna`}
                </button>
              ))}
            </div>
          </>
        )}
        <p className="mt-2 px-2 text-xs text-muted-foreground">
          {cutoff ? t`Datele SEAP disponibile ajung până în ${monthText(cutoff)}.` : null}{' '}
          <button
            type="button"
            className="underline underline-offset-2 hover:text-foreground"
            onClick={() => {
              setOpen(false)
              onFilters()
            }}
          >
            {t`Alte luni, în Filtre`}
          </button>
        </p>
      </PopoverContent>
    </Popover>
  )
}
