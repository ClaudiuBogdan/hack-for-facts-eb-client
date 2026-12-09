import type { ReactNode } from 'react'
import { Link, useSearch } from '@tanstack/react-router'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useParliamentAgendas } from '@/features/parliament/hooks/use-parliament-data'
import { AGENDA_FIRST_YEAR, formatAgendaDay, isJointSittingTitle } from '@/features/parliament/lib/agenda-format'
import { countedNoun } from '@/features/parliament/lib/list-surface-theme'
import { HUB_CAPTION_CLASS } from '@/features/statistics/components/hub/hub-chrome'
import { cn } from '@/lib/utils'
import type { ParliamentAgenda } from '@/schemas/parliament'
import { AgendaLink, AgendaLoadError, AgendaRow, AgendaRowsPending, EMPTY_CLASS, JointMark, LEDGER_LIST_CLASS, MONTHS_RO, agendaDays, readDay, type AgendaMonth } from './tab-agenda.parts'

/**
 * The calendar design: one month of sitting days, and that month's agendas beside it.
 *
 * A month is read with the list's own filter (`sittingFrom`, `sittingTo`), so it is always a first page: the months
 * seen so far hold at most ten agendas against a page of twenty, and the panel says so if a month ever holds more.
 * The month shown first is the newest agenda's, read from the data, never from the clock: a recess month would open
 * empty, and a clock differs between the server and the browser.
 */

const pad = (value: number) => String(value).padStart(2, '0')

export const monthKey = (month: AgendaMonth) => `${String(month.year)}-${pad(month.month)}`

const daysInMonth = (month: AgendaMonth) => new Date(Date.UTC(month.year, month.month, 0)).getUTCDate()

/** Monday first: 0 for a month that starts on a Monday, 6 for one that starts on a Sunday. */
const leadingBlanks = (month: AgendaMonth) => (new Date(Date.UTC(month.year, month.month - 1, 1)).getUTCDay() + 6) % 7

const stepMonth = (month: AgendaMonth, by: 1 | -1): AgendaMonth => {
  const index = month.year * 12 + (month.month - 1) + by
  return { year: Math.floor(index / 12), month: (index % 12) + 1 }
}

const compareMonths = (left: AgendaMonth, right: AgendaMonth) => left.year * 12 + left.month - (right.year * 12 + right.month)

export const monthName = (month: AgendaMonth) => `${MONTHS_RO[month.month - 1] ?? ''} ${String(month.year)}`

const capitalised = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

/** The month of the latest dated sitting day among a page's agendas (the list is served latest first). */
export function latestMonthOf(agendas: readonly ParliamentAgenda[] | undefined): AgendaMonth | undefined {
  let latest: string | undefined
  for (const agenda of agendas ?? []) for (const date of agendaDays(agenda)) if (latest === undefined || date > latest) latest = date
  const day = latest === undefined ? undefined : readDay(latest)
  return day ? { year: day.year, month: day.month } : undefined
}

type DayMark = { readonly agendas: readonly ParliamentAgenda[]; readonly hasChamber: boolean; readonly hasJoint: boolean }

/** The month's sitting days, each with the agendas that plan it. Days of an agenda outside the month are left out. */
function marksOf(month: AgendaMonth, agendas: readonly ParliamentAgenda[]): ReadonlyMap<number, DayMark> {
  const prefix = `${monthKey(month)}-`
  const marks = new Map<number, DayMark>()
  for (const agenda of agendas) {
    const joint = isJointSittingTitle(agenda.title)
    for (const date of agendaDays(agenda)) {
      if (!date.startsWith(prefix)) continue
      const day = Number(date.slice(8, 10))
      const before = marks.get(day)
      marks.set(day, { agendas: [...(before?.agendas ?? []), agenda], hasChamber: (before?.hasChamber ?? false) || !joint, hasJoint: (before?.hasJoint ?? false) || joint })
    }
  }
  return marks
}

export type MonthRead =
  | { readonly status: 'loading' }
  | { readonly status: 'failed'; readonly retry: () => void }
  | { readonly status: 'ready'; readonly agendas: readonly ParliamentAgenda[]; readonly total: number }

const WEEKDAYS = [
  { short: 'L', name: 'luni' },
  { short: 'Ma', name: 'marți' },
  { short: 'Mi', name: 'miercuri' },
  { short: 'J', name: 'joi' },
  { short: 'V', name: 'vineri' },
  { short: 'S', name: 'sâmbătă' },
  { short: 'D', name: 'duminică' },
]

const STEP_CLASS = 'inline-flex size-11 shrink-0 items-center justify-center rounded-sm border text-foreground transition-colors'
const LIST_ID = 'lista-lunii'

/** One step of the month: a link, so a month can be shared; where there is no month to go to, the same box, dimmed. */
function MonthStep({ to, label, children }: { readonly to: AgendaMonth | undefined; readonly label: string; readonly children: ReactNode }) {
  if (!to) {
    return (
      <span aria-hidden="true" className={cn(STEP_CLASS, 'opacity-30')}>
        {children}
      </span>
    )
  }
  return (
    <AgendaLink patch={{ luna: monthKey(to), an: undefined, pagina: undefined }} ariaLabel={`${label}: ${monthName(to)}`} className={cn(STEP_CLASS, 'hover:bg-muted')}>
      {children}
    </AgendaLink>
  )
}

const DAY_CLASS = 'flex h-11 w-full items-center justify-center text-sm tabular-nums'

/** A sitting day: a link to its agenda. A day planned by more than one agenda leads to the month's list instead. */
function SittingDay({ month, day, mark }: { readonly month: AgendaMonth; readonly day: number; readonly mark: DayMark }) {
  const search = useSearch({ strict: false }) as Record<string, unknown>
  const date = formatAgendaDay(`${monthKey(month)}-${pad(day)}`)
  const kind = mark.hasChamber && mark.hasJoint ? 'ședință a Camerei Deputaților și ședință comună cu Senatul' : mark.hasJoint ? 'ședință comună cu Senatul' : 'ședință a Camerei Deputaților'
  // A filled square for the Chamber, a hollow one for a joint sitting: the legend's two shapes.
  const className = cn(DAY_CLASS, 'rounded-sm font-semibold ring-1 ring-inset ring-background transition-opacity hover:opacity-80', mark.hasChamber ? 'bg-primary text-primary-foreground' : 'border-2 border-primary text-foreground')
  const only = mark.agendas.length === 1 ? mark.agendas[0] : undefined
  if (only) {
    return (
      <Link to="/parlament/agenda/$agendaKey" params={{ agendaKey: only.agendaKey }} aria-label={`${date}: ${kind}, ${String(only.itemCount)} ${countedNoun(only.itemCount, 'punct', 'puncte')}`} className={className}>
        {day}
      </Link>
    )
  }
  return (
    <Link to="." search={search as never} hash={LIST_ID} resetScroll={false} aria-label={`${date}: ${String(mark.agendas.length)} ordini de zi, vezi lista lunii`} className={className}>
      {day}
      <span aria-hidden="true" className="ml-0.5 text-[0.625rem] font-normal">
        ×{mark.agendas.length}
      </span>
    </Link>
  )
}

/**
 * The month: the stepper, one line that says what the month holds, six weeks of days (always six, so nothing under
 * the stepper moves from month to month), the legend, and the month's agendas. Without a month yet (the newest
 * agenda is still being read) the same frame stands empty.
 */
export function MonthPanel({
  month,
  newestMonth,
  read,
  emptyNote,
}: {
  readonly month: AgendaMonth | undefined
  /** The newest agenda's month: the stepper does not go past it. Unknown until the first page is read. */
  readonly newestMonth: AgendaMonth | undefined
  readonly read: MonthRead
  /** Said in place of the list when there is no month to show (a year with no dated sitting). */
  readonly emptyNote?: string
}) {
  const agendas = read.status === 'ready' ? read.agendas : []
  const marks = month ? marksOf(month, agendas) : new Map<number, DayMark>()
  const blanks = month ? leadingBlanks(month) : 0
  const length = month ? daysInMonth(month) : 0
  const firstMonth: AgendaMonth = { year: AGENDA_FIRST_YEAR, month: 1 }
  const previous = month && compareMonths(month, firstMonth) > 0 ? stepMonth(month, -1) : undefined
  const next = month && newestMonth && compareMonths(month, newestMonth) < 0 ? stepMonth(month, 1) : undefined
  const awayFromNewest = month !== undefined && newestMonth !== undefined && compareMonths(month, newestMonth) !== 0

  const summary =
    emptyNote ??
    (read.status === 'loading'
      ? 'Se încarcă…'
      : read.status === 'failed'
        ? 'Zilele de ședință nu s-au încărcat.'
        : agendas.length === 0
          ? 'Nicio ordine de zi cu ședințe în această lună'
          : `${String(agendas.length)} ${countedNoun(agendas.length, 'ordine de zi', 'ordini de zi')} · ${String(marks.size)} ${countedNoun(marks.size, 'zi de ședință', 'zile de ședință')}`)

  return (
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
      <div className="min-w-0 lg:col-span-5" data-agenda-calendar>
        <div className="max-w-sm">
          <div className="flex items-center justify-between gap-3">
            <MonthStep to={previous} label="Luna dinainte">
              <ChevronLeft aria-hidden="true" className="size-4" />
            </MonthStep>
            <h2 className="min-w-0 truncate text-base font-semibold text-foreground" aria-live="polite">
              {month ? capitalised(monthName(month)) : <span aria-hidden="true" className="inline-block h-3 w-32 animate-pulse rounded-sm bg-muted align-middle" />}
            </h2>
            <MonthStep to={next} label="Luna următoare">
              <ChevronRight aria-hidden="true" className="size-4" />
            </MonthStep>
          </div>
          <p className="mt-2 h-5 truncate text-center text-xs text-muted-foreground">{summary}</p>
          <table className="mt-2 w-full table-fixed border-collapse">
            <caption className="sr-only">{month ? `Zilele de ședință din ${monthName(month)}` : 'Zilele de ședință'}</caption>
            <thead>
              <tr>
                {WEEKDAYS.map((weekday) => (
                  <th key={weekday.short} scope="col" abbr={weekday.name} className="h-6 p-0 text-center text-xs font-normal text-muted-foreground">
                    {weekday.short}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {Array.from({ length: 6 }, (_, week) => (
                <tr key={week}>
                  {Array.from({ length: 7 }, (_, weekday) => {
                    const day = week * 7 + weekday - blanks + 1
                    const mark = marks.get(day)
                    return (
                      <td key={weekday} className="p-0">
                        {month === undefined || day < 1 || day > length ? (
                          <span className={DAY_CLASS} />
                        ) : mark ? (
                          <SittingDay month={month} day={day} mark={mark} />
                        ) : (
                          <span className={cn(DAY_CLASS, 'text-muted-foreground')}>{day}</span>
                        )}
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <span aria-hidden="true" className="size-2 shrink-0 rounded-[2px] bg-primary" />
              Ședință a Camerei Deputaților
            </span>
            <JointMark />
          </p>
        </div>
      </div>

      <div id={LIST_ID} className="min-w-0 scroll-mt-16 lg:col-span-7">
        <p className={cn(HUB_CAPTION_CLASS, 'mb-2')}>Ordinile de zi ale lunii</p>
        {emptyNote !== undefined ? (
          <p className={EMPTY_CLASS}>{emptyNote}</p>
        ) : read.status === 'loading' ? (
          <AgendaRowsPending rows={4} stacked />
        ) : read.status === 'failed' ? (
          <AgendaLoadError onRetry={read.retry} />
        ) : agendas.length === 0 ? (
          <p className={EMPTY_CLASS}>Nicio ordine de zi cu ședințe în {month ? monthName(month) : 'această lună'}.</p>
        ) : (
          <>
            <ol className={LEDGER_LIST_CLASS}>
              {agendas.map((agenda) => (
                <AgendaRow key={agenda.agendaKey} agenda={agenda} stacked />
              ))}
            </ol>
            {read.total > agendas.length ? (
              <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
                Se văd primele {agendas.length} din {read.total} ordini de zi ale lunii. Restul se găsesc cu căutarea după dată.
              </p>
            ) : null}
          </>
        )}
        {/* The last thing in the panel: nothing stands under it to move when it shows. */}
        {awayFromNewest ? (
          <AgendaLink patch={{ luna: undefined, an: undefined, pagina: undefined }} className="mt-3 inline-flex min-h-11 items-center text-sm font-medium text-foreground underline-offset-4 hover:underline">
            La cea mai recentă lună
            <span aria-hidden="true">&nbsp;→</span>
          </AgendaLink>
        ) : null}
      </div>
    </div>
  )
}

/** A month and its read: the list's first page, filtered to the month's days. */
export function MonthOfAgendas({ month, newestMonth }: { readonly month: AgendaMonth; readonly newestMonth: AgendaMonth | undefined }) {
  const key = monthKey(month)
  const { data, isLoading, isError, refetch } = useParliamentAgendas(1, { sittingFrom: `${key}-01`, sittingTo: `${key}-${pad(daysInMonth(month))}` })
  const read: MonthRead = data ? { status: 'ready', agendas: data.agendas, total: data.total } : isError && !isLoading ? { status: 'failed', retry: () => void refetch() } : { status: 'loading' }
  return <MonthPanel month={month} newestMonth={newestMonth} read={read} />
}
