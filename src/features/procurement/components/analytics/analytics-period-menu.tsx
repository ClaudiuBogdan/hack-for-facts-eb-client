import { useRef, useState, type ReactNode } from 'react'
import { t } from '@lingui/core/macro'
import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react'
import { IndicatorToggle } from '@/components/landing-skin/indicator-toggle'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { cn } from '@/lib/utils'
import { periodParam, POPULATIONS, type Period, type Query } from '../../lib/analytics-model'
import { monthText } from '../../lib/home-format'
import type { Answer } from '../../hooks/use-procurement-analytics'
import { firstMenuYear, MENU_FIRST_YEAR, menuStartYear, menuYears, monthPeriod, pad, quarterMonths, samePeriod, stepOf, type PeriodStep } from '../../lib/analytics-period-steps'
import { monthsText, partialYearText } from '../../lib/analytics-text'

/**
 * The analytics period, picked as the national budget's analysis picks its own (owner, 30 November 2026: „fix the
 * header on procurement; check the national budget and private companies analytics design"): one bordered menu,
 * „Perioada: …", first under the headline, opening on three steps — a year (or the last twelve months), a quarter,
 * a month from 1 January or alone. Every choice is one of the page's own periods: a quarter and a month are months
 * from–to. Months and years past the data are dimmed, and until the data's last month is read only the last twelve
 * months can be chosen. The data's own year, when partial, says so („2026, până în octombrie"). Any other run of
 * months is the filter panel's (De la, Până la); the menu hands the focus to it and gets it back on its close.
 * A period or population changed under it (Back, a question) resets where it opens, the trigger kept mounted.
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
  // The data's last year, once read; the asked year's until then (no dated cell is offered before).
  const lastYear = cutoff ? Number(cutoff.slice(0, 4)) : query.period.kind === 'year' ? query.period.year : MENU_FIRST_YEAR
  // Contracts and frameworks start at the API's floor year when it is before 2018; direct purchases in 2018 (owner, 25 December 2026).
  const start = menuStartYear(POPULATIONS[query.tip].cutoff === 'contract' ? answer.cutoff?.contractFloor : null)
  const firstYear = firstMenuYear(query.period, start)
  const trigger = useRef<HTMLButtonElement>(null)
  const toFilters = useRef(false)
  const [open, setOpen] = useState(false)
  const [where, setWhere] = useState(() => stepOf(query.period))
  // The period or the population changed under the menu (Back, a question): it opens on the new one.
  const asked = `${query.tip}:${periodParam(query.period) ?? ''}`
  const [seen, setSeen] = useState(asked)
  if (seen !== asked) {
    setSeen(asked)
    setWhere(stepOf(query.period))
  }
  const { step, fromJanuary } = where
  // The last twelve months open on the data's last year, once read; any year stays within the menu's.
  const year = Math.max(firstYear, Math.min(where.year ?? lastYear, lastYear))
  const set = (patch: Partial<typeof where>) => setWhere((current) => ({ ...current, ...patch }))
  const toggle = (next: boolean) => {
    if (next) setWhere(stepOf(query.period))
    setOpen(next)
  }
  const choose = (period: Period) => {
    setOpen(false)
    onChange({ ...query, period })
  }
  const isAsked = (period: Period) => samePeriod(query.period, period)
  const pickClass = (period: Period, extra?: string | false) => cn(PICK, extra, isAsked(period) && 'border-primary font-semibold')
  const pending = <div className="mt-2 h-24 animate-pulse bg-muted/40" aria-hidden="true" />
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
      <PopoverTrigger ref={trigger} className={triggerClassName}>
        {label}
        <ChevronDown className="size-3.5 shrink-0" aria-hidden="true" />
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-80 max-w-[calc(100vw-2rem)] p-2"
        onCloseAutoFocus={(event) => {
          if (!toFilters.current) return
          // The panel opens from the period's button: it is focused first, so the panel gives the focus back to it.
          toFilters.current = false
          event.preventDefault()
          trigger.current?.focus()
          onFilters()
        }}
      >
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
          <>
            <div className="mt-2 grid grid-cols-4 gap-1 px-1">
              <button type="button" aria-pressed={isAsked({ kind: 'recent' })} onClick={() => choose({ kind: 'recent' })} className={pickClass({ kind: 'recent' }, 'col-span-2')}>
                {t`Ultimele 12 luni`}
              </button>
              {cutoff
                ? menuYears(lastYear, query.period, start).map((value) => {
                    const period: Period = { kind: 'year', year: value }
                    const partial = value === lastYear && !cutoff.endsWith('-12')
                    return (
                      <button key={value} type="button" disabled={value > lastYear} aria-pressed={isAsked(period)} onClick={() => choose(period)} className={pickClass(period, partial && 'col-span-2')}>
                        {partial ? partialYearText(value, cutoff) : value}
                      </button>
                    )
                  })
                : null}
            </div>
            {cutoff ? null : pending}
          </>
        ) : !cutoff ? (
          pending
        ) : step === 'trimestru' ? (
          <>
            {yearNav}
            <div className="mt-2 grid grid-cols-4 gap-1 px-1">
              {[1, 2, 3, 4].map((quarter) => {
                const months = quarterMonths(year, quarter)
                const period: Period = { kind: 'months', ...months }
                const name = t({ message: `T${quarter}`, comment: 'A quarter in the period menu: its number' })
                return (
                  // Its visible name first (what a voice command says), then its months.
                  <button key={quarter} type="button" disabled={months.to > cutoff} aria-label={`${name}, ${monthsText(months)}`} aria-pressed={isAsked(period)} onClick={() => choose(period)} className={pickClass(period)}>
                    {name}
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
                const months = { from: fromJanuary ? `${year}-01` : month, to: month }
                const period = monthPeriod(month, fromJanuary)
                return (
                  <button key={month} type="button" disabled={month > cutoff} aria-label={monthsText(months)} aria-pressed={isAsked(period)} onClick={() => choose(period)} className={pickClass(period)}>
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
              toFilters.current = true
              setOpen(false)
            }}
          >
            {t`Alte luni, în Filtre`}
          </button>
        </p>
      </PopoverContent>
    </Popover>
  )
}
