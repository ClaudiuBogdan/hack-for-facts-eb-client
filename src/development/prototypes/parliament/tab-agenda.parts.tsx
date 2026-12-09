import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useNavigate, useSearch } from '@tanstack/react-router'
import { ChevronLeft, ChevronRight, Search, X } from 'lucide-react'
import { SignInToSeeMore } from '@/components/auth/sign-in-to-see-more'
import { useHoldLaterPage, usePagingGate, type PagingGateState } from '@/components/auth/use-paging-gate'
import { ChoiceSelect } from '@/components/ui/choice-select'
import { Input } from '@/components/ui/input'
import { AGENDAS_PAGE_SIZE, type ParliamentAgendaFilterInput } from '@/features/parliament/api/parliament-agenda-api.live'
import { useParliamentAgendas } from '@/features/parliament/hooks/use-parliament-data'
import { AGENDA_FIRST_YEAR, agendaSpan, agendaTranscriptCount, agendaYearOptions, formatAgendaDay, formatAgendaDayRange, isJointSittingTitle } from '@/features/parliament/lib/agenda-format'
import { countedNoun, formatParliamentTotal } from '@/features/parliament/lib/list-surface-theme'
import { HubInfoNote } from '@/features/statistics/components/hub/hub-info-note'
import { isAuthRequired } from '@/lib/api/auth-required'
import { cn } from '@/lib/utils'
import type { ParliamentAgenda } from '@/schemas/parliament'
import { useTabSearch } from './tabs.shared'

/**
 * What the three designs of the "Ordinea de zi" tab share: the address keys, the search and the year, the row of
 * one agenda, the list with its states, and the pages.
 *
 * The address keeps today's keys (`pagina`, `an`, `q`, read as `parseAgendaSearch` reads them) and adds one for the
 * calendar design: `luna=YYYY-MM`.
 */

// ── the address ──────────────────────────────────────────────────────────────

export type AgendaMonth = { readonly year: number; readonly month: number }

export type AgendaTabState = {
  /** The page asked for; an anonymous reader is held on the first. */
  readonly page: number
  readonly year: number | undefined
  readonly q: string | undefined
  /** The calendar design's month; `month` counts from 1. */
  readonly month: AgendaMonth | undefined
}

export function useAgendaTabState(): AgendaTabState {
  const search = useTabSearch()
  const page = Number(search.pagina)
  const year = Number(search.an)
  const q = search.q?.trim()
  const month = /^(\d{4})-(\d{2})$/.exec(search.luna ?? '')
  const monthNumber = month ? Number(month[2]) : 0
  const monthYear = month ? Number(month[1]) : 0
  return {
    page: Number.isInteger(page) && page > 1 ? page : 1,
    year: Number.isInteger(year) && year >= AGENDA_FIRST_YEAR && year <= AGENDA_FIRST_YEAR + 200 ? year : undefined,
    q: q ? q : undefined,
    month: monthNumber >= 1 && monthNumber <= 12 && monthYear >= AGENDA_FIRST_YEAR && monthYear <= AGENDA_FIRST_YEAR + 200 ? { year: monthYear, month: monthNumber } : undefined,
  }
}

/** The prototype's keys as they are written: a number stays a number, so the address reads `pagina=2`, `an=2019`. */
export type AgendaPatch = Readonly<Record<string, string | number | undefined>>

export const CLEAR_FILTERS: AgendaPatch = { q: undefined, an: undefined, luna: undefined, pagina: undefined }

/** A link that changes the tab's keys and keeps the rest (the variant included). A new page starts at the top. */
export function AgendaLink({
  patch,
  className,
  children,
  toTop = false,
  hash,
  ariaLabel,
  ariaCurrent,
}: {
  readonly patch: AgendaPatch
  readonly className?: string
  readonly children: ReactNode
  readonly toTop?: boolean
  readonly hash?: string
  readonly ariaLabel?: string
  readonly ariaCurrent?: 'page' | 'date'
}) {
  const search = useSearch({ strict: false }) as Record<string, unknown>
  return (
    <Link to="." search={{ ...search, ...patch } as never} hash={hash ?? ''} resetScroll={toTop} className={className} aria-label={ariaLabel} aria-current={ariaCurrent}>
      {children}
    </Link>
  )
}

/** Writes the tab's keys from a field: it replaces the history entry and leaves the page where it is. */
export function useAgendaNavigate(): (patch: AgendaPatch) => void {
  const navigate = useNavigate()
  return (patch) => {
    void navigate({ to: '.', search: ((previous: Record<string, unknown>) => ({ ...previous, ...patch })) as never, replace: true, resetScroll: false })
  }
}

// ── dates ────────────────────────────────────────────────────────────────────

export const MONTHS_RO = ['ianuarie', 'februarie', 'martie', 'aprilie', 'mai', 'iunie', 'iulie', 'august', 'septembrie', 'octombrie', 'noiembrie', 'decembrie']
const MONTHS_RO_SHORT = ['ian.', 'feb.', 'mart.', 'apr.', 'mai', 'iun.', 'iul.', 'aug.', 'sept.', 'oct.', 'nov.', 'dec.']

type Day = { readonly year: number; readonly month: number; readonly day: number }

/** A calendar day read from the date's own text, never through local time. */
export function readDay(iso: string): Day | undefined {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso)
  return match ? { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) } : undefined
}

/** "7 dec. 2026": a day with its year, for a narrow column. */
export function formatDayShort(iso: string): string {
  const day = readDay(iso)
  return day ? `${String(day.day)} ${MONTHS_RO_SHORT[day.month - 1] ?? ''} ${String(day.year)}` : iso
}

/** The dated sitting days of an agenda, each once, oldest first. */
export function agendaDays(agenda: ParliamentAgenda): readonly string[] {
  const days = new Set<string>()
  for (const sitting of agenda.sittings) if (sitting.date !== undefined) days.add(sitting.date.slice(0, 10))
  return [...days].sort((left, right) => left.localeCompare(right))
}

/**
 * The days an agenda plans, said as the source titles them: "7 și 9 decembrie 2026" for two days, "3 – 6 august 2026"
 * for a run of days, "9, 10 și 12 martie 2021" for days apart. A span says "7 – 9" for a Monday and a Wednesday,
 * which reads as three days; the days themselves do not.
 */
export function agendaDaysLabel(agenda: ParliamentAgenda): string {
  const dates = agendaDays(agenda)
  const days = dates.map((date) => readDay(date)).filter((day): day is Day => day !== undefined)
  const first = days[0]
  const last = days[days.length - 1]
  if (!first || !last || days.length !== dates.length) return 'Ședință fără dată publicată'
  if (days.length === 1) return formatAgendaDay(dates[0] ?? '')
  const sameMonth = days.every((day) => day.year === first.year && day.month === first.month)
  if (!sameMonth) return formatAgendaDayRange(dates[0], dates[dates.length - 1]) ?? 'Ședință fără dată publicată'
  const tail = `${MONTHS_RO[first.month - 1] ?? ''} ${String(first.year)}`
  const isRun = days.every((day, index) => index === 0 || day.day === (days[index - 1]?.day ?? 0) + 1)
  if (days.length > 2 && isRun) return `${String(first.day)} – ${String(last.day)} ${tail}`
  const numbers = days.map((day) => String(day.day))
  return `${numbers.slice(0, -1).join(', ')} și ${numbers[numbers.length - 1] ?? ''} ${tail}`
}

/** True when the label above could not name every day (the days run over two months). */
function daysNeedCount(agenda: ParliamentAgenda): boolean {
  const days = agendaDays(agenda)
  return days.length > 1 && new Set(days.map((date) => date.slice(0, 7))).size > 1
}

// ── marks ────────────────────────────────────────────────────────────────────

/** A joint sitting of the two chambers: a hollow square and its name. The same shape marks it in the calendar. */
export function JointMark({ className }: { readonly className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 text-xs text-muted-foreground', className)}>
      <span aria-hidden="true" className="size-2 shrink-0 rounded-[2px] border-2 border-primary" />
      Ședință comună cu Senatul
    </span>
  )
}

// ── the read ─────────────────────────────────────────────────────────────────

export type AgendaListRead = {
  readonly page: number
  readonly lastPage: number
  readonly total: number | undefined
  readonly agendas: readonly ParliamentAgenda[]
  readonly isLoading: boolean
  /** The read failed for a reason other than a refused page. */
  readonly isFailed: boolean
  /** A later page the API refused, with nothing to keep on screen. */
  readonly isRefused: boolean
  readonly gate: PagingGateState
  readonly hasFilters: boolean
  /** The title search is one of the filters. */
  readonly hasQuery: boolean
  readonly retry: () => void
}

/** The list's filter as today's page sends it: the sitting year (never the approval year) and the title search. */
export function agendaFilterOf(state: Pick<AgendaTabState, 'year' | 'q'>): ParliamentAgendaFilterInput | undefined {
  // No filter is `undefined`, not `{}`: the main page's read of the first page has that key, and is reused.
  if (state.year === undefined && state.q === undefined) return undefined
  return { ...(state.year !== undefined ? { sittingYear: state.year } : {}), ...(state.q !== undefined ? { q: state.q } : {}) }
}

/** One page of the list, read as today's page reads it: an anonymous reader is held on the first page. */
export function useAgendaList(state: AgendaTabState): AgendaListRead {
  const holdPage = useHoldLaterPage(state.page > 1)
  const page = holdPage ? 1 : state.page
  const { data, isLoading, isError, error, refetch } = useParliamentAgendas(page, agendaFilterOf(state))
  const total = data?.total
  const lastPage = Math.max(Math.ceil((total ?? 0) / AGENDAS_PAGE_SIZE), 1)
  const agendas = data?.agendas ?? []
  const refused = isError && isAuthRequired(error)
  const gate = usePagingGate({ hasMore: data !== undefined && page < lastPage, error })
  return {
    page,
    lastPage,
    total,
    agendas,
    isLoading,
    isFailed: isError && !refused,
    isRefused: refused && agendas.length === 0,
    gate,
    hasFilters: state.year !== undefined || state.q !== undefined,
    hasQuery: state.q !== undefined,
    retry: () => void refetch(),
  }
}

// ── search, year, count ──────────────────────────────────────────────────────

const SEARCH_DEBOUNCE_MS = 300

/**
 * The search, applied as the reader types (today's behaviour). It matches the agenda's title, which is a fixed
 * phrase and a date: so the field asks for a date, and a bill number typed here finds nothing.
 */
export function AgendaSearchField({ value, className }: { readonly value: string | undefined; readonly className?: string }) {
  const write = useAgendaNavigate()
  const committed = value ?? ''
  const [draft, setDraft] = useState(committed)
  const lastCommitted = useRef(committed)
  // The latest writer, for the timer: the router hands out a new one on every render.
  const writeNow = useRef(write)
  useEffect(() => {
    writeNow.current = write
  })

  // The address changed elsewhere (a cleared filter, a shared link): the field follows it.
  useEffect(() => {
    if (committed !== lastCommitted.current) {
      lastCommitted.current = committed
      setDraft(committed)
    }
  }, [committed])

  useEffect(() => {
    const next = draft.trim()
    if (next === lastCommitted.current) return
    const handle = window.setTimeout(() => {
      lastCommitted.current = next
      writeNow.current({ q: next.length > 0 ? next : undefined, pagina: undefined })
    }, SEARCH_DEBOUNCE_MS)
    return () => window.clearTimeout(handle)
  }, [draft])

  return (
    <div className={cn('relative min-w-0', className)}>
      <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        type="search"
        inputMode="search"
        autoComplete="off"
        aria-label="Caută după data ședinței"
        placeholder="Caută o dată: „iunie 2019”"
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        // 16 px on every screen: a smaller field makes a phone zoom the page when it takes the focus.
        className="h-11 rounded-sm pl-9 pr-11 text-base md:text-base [&::-webkit-search-cancel-button]:hidden"
      />
      {draft ? (
        <button
          type="button"
          onClick={() => {
            lastCommitted.current = ''
            setDraft('')
            write({ q: undefined, pagina: undefined })
          }}
          aria-label="Șterge căutarea"
          className="absolute right-0 top-0 inline-flex size-11 items-center justify-center text-muted-foreground transition-colors hover:text-foreground"
        >
          <X aria-hidden="true" className="size-4" />
        </button>
      ) : null}
    </div>
  )
}

const ALL_YEARS = 'toti'

/**
 * The sitting year: the site's dropdown under a mouse, the phone's own picker on touch. `allYears` adds "Toți anii"
 * (the list designs); the calendar design always stands in one year.
 */
export function AgendaYearSelect({ value, allYears, onPick }: { readonly value: number | undefined; readonly allYears: boolean; readonly onPick: (year: number | undefined) => void }) {
  const years = agendaYearOptions(new Date())
  const options = [...(allYears ? [{ value: ALL_YEARS, label: 'Toți anii' }] : []), ...years.map((year) => ({ value: String(year), label: String(year) }))]
  return (
    <ChoiceSelect
      label="Anul ședinței"
      value={value === undefined ? (allYears ? ALL_YEARS : '') : String(value)}
      groups={[{ options }]}
      onChange={(next) => onPick(next === ALL_YEARS || next === '' ? undefined : Number(next))}
      triggerClassName="h-11 w-32 rounded-sm text-base sm:text-sm"
    >
      {value === undefined && !allYears ? <span className="truncate text-muted-foreground">Anul</span> : undefined}
    </ChoiceSelect>
  )
}

/** What the list is, behind one mark: today's "about" words, the reach of the list, the source. */
export function AgendaAbout({ children }: { readonly children?: ReactNode }) {
  return (
    <HubInfoNote label="Despre aceste date și surse">
      <p>
        O ordine de zi este un <strong className="font-semibold text-foreground">plan de lucru</strong>, nu o consemnare. Prezența unui proiect aici nu dovedește că a fost dezbătut sau votat:
        pentru ce s-a întâmplat efectiv, deschide stenograma ședinței.
      </p>
      <p>Lista cuprinde plenul Camerei Deputaților și ședințele comune cu Senatul, din 2001. Ordinea de zi a plenului Senatului nu este inclusă.</p>
      <p>Căutarea citește titlul ordinii de zi, adică data ședinței. Un proiect se caută în lista „Proiecte”.</p>
      {children}
      <p>Sursa: Camera Deputaților, cdep.ro.</p>
    </HubInfoNote>
  )
}

/** "45 de ordini de zi în 2026": the count the API gives for the filters in the address, with the way to clear them. */
export function AgendaCount({ total, state, about }: { readonly total: number | undefined; readonly state: Pick<AgendaTabState, 'year' | 'q'>; readonly about?: ReactNode }) {
  const hasFilters = state.year !== undefined || state.q !== undefined
  return (
    <p className="flex min-h-11 min-w-0 flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
      {total === undefined ? (
        <span aria-hidden="true" className="inline-block h-3 w-32 animate-pulse rounded-sm bg-muted" />
      ) : (
        <span>
          {total === 0 ? (
            'Nicio ordine de zi'
          ) : (
            <>
              <span className="font-semibold tabular-nums text-foreground">{formatParliamentTotal(total)}</span> {countedNoun(total, 'ordine de zi', 'ordini de zi')}
            </>
          )}
          {state.year !== undefined ? ` în ${String(state.year)}` : null}
          {state.q !== undefined ? ` cu „${state.q}” în titlu` : null}
        </span>
      )}
      {about ?? <AgendaAbout />}
      {hasFilters ? (
        <AgendaLink patch={CLEAR_FILTERS} className="inline-flex min-h-11 items-center font-medium text-foreground underline-offset-4 hover:underline">
          Șterge filtrele
        </AgendaLink>
      ) : null}
    </p>
  )
}

/**
 * The working row: the search, the year, then the count (`children`). The fields stay where they are when one is
 * used. The calendar design shows the year it stands in (`year`, no "Toți anii") and leaves its month when a year
 * is picked (`yearLeavesMonth`).
 */
export function AgendaToolbar({
  q,
  year,
  allYears = true,
  yearLeavesMonth = false,
  children,
}: {
  readonly q: string | undefined
  readonly year: number | undefined
  readonly allYears?: boolean
  readonly yearLeavesMonth?: boolean
  readonly children: ReactNode
}) {
  const write = useAgendaNavigate()
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <AgendaSearchField value={q} className="w-full sm:w-auto sm:max-w-md sm:flex-1" />
      <AgendaYearSelect value={year} allYears={allYears} onPick={(picked) => write({ an: picked, pagina: undefined, ...(yearLeavesMonth ? { luna: undefined } : {}) })} />
      <div className="min-w-0 sm:ml-auto">{children}</div>
    </div>
  )
}

// ── the row ──────────────────────────────────────────────────────────────────

export const LEDGER_LIST_CLASS = 'divide-y divide-border/70 border-y border-border/70'
const CELL_CLASS = 'hidden shrink-0 text-right text-sm tabular-nums sm:block'
const COLUMN_WIDTHS = { items: 'w-16', bills: 'w-16', transcripts: 'w-24', approved: 'w-28' } as const

/** The names of the row's columns, from `sm`: on a phone the row says its figures in words. */
export function AgendaLedgerHead() {
  return (
    <div aria-hidden="true" className="hidden items-end gap-6 px-1 pb-2 text-xs text-muted-foreground sm:flex">
      <span className="min-w-0 flex-1">Zilele de ședință</span>
      <span className={cn('text-right', COLUMN_WIDTHS.items)}>Puncte</span>
      <span className={cn('text-right', COLUMN_WIDTHS.bills)}>Proiecte</span>
      <span className={cn('text-right', COLUMN_WIDTHS.transcripts)}>Stenograme</span>
      <span className={cn('text-right', COLUMN_WIDTHS.approved)}>Aprobată la</span>
    </div>
  )
}

/**
 * One agenda: its days lead (every title opens with the same twelve words), then the figures. From `sm` the figures
 * stand in columns, one line a row; on a phone, or with `stacked` (a narrow column), they are a line of words under
 * the days. The whole row opens the agenda's page.
 */
export function AgendaRow({ agenda, stacked = false }: { readonly agenda: ParliamentAgenda; readonly stacked?: boolean }) {
  const span = agendaSpan(agenda.sittings)
  const joint = isJointSittingTitle(agenda.title)
  const transcripts = agendaTranscriptCount(agenda)
  const words = [
    `${String(agenda.itemCount)} ${countedNoun(agenda.itemCount, 'punct', 'puncte')}`,
    // The bills the agenda names, not only those with a page here (today's rule).
    agenda.namedBillCount > 0 ? `${String(agenda.namedBillCount)} ${countedNoun(agenda.namedBillCount, 'proiect', 'proiecte')}` : null,
    transcripts > 0 ? `${String(transcripts)} ${countedNoun(transcripts, 'stenogramă', 'stenograme')}` : null,
    agenda.approvedDate === undefined ? 'fără dată de aprobare publicată' : `aprobată la ${formatDayShort(agenda.approvedDate)}`,
  ]
    .filter((word): word is string => word !== null)
    // Each fact wraps whole: a date is never cut over two lines.
    .map((word) => word.replace(/ /g, '\u00a0'))
  // Said in both layouts: what the days' label cannot say.
  const dayNotes = [
    daysNeedCount(agenda) ? `${String(span.datedDays)} zile de ședință` : null,
    span.undatedDays > 0 ? `${String(span.undatedDays)} ${span.undatedDays === 1 ? 'ședință fără dată' : 'ședințe fără dată'}` : null,
  ].filter((note): note is string => note !== null)

  return (
    <li data-agenda-row>
      <Link
        to="/parlament/agenda/$agendaKey"
        params={{ agendaKey: agenda.agendaKey }}
        className={cn('group block px-1 py-2.5 transition-colors hover:bg-muted/40', !stacked && 'sm:flex sm:items-baseline sm:gap-6 sm:py-3')}
      >
        <span className={cn('block min-w-0', !stacked && 'sm:flex sm:flex-1 sm:flex-wrap sm:items-baseline sm:gap-x-3')}>
          <span className="block text-sm font-medium leading-snug text-foreground group-hover:underline group-hover:underline-offset-4">{agendaDaysLabel(agenda)}</span>
          {joint ? <JointMark className={cn('mt-1 flex', !stacked && 'sm:mt-0')} /> : null}
          {dayNotes.length > 0 ? <span className={cn('mt-0.5 block text-xs text-muted-foreground', !stacked && 'sm:mt-0')}>{dayNotes.join(' · ')}</span> : null}
        </span>
        <span className={cn('mt-0.5 block text-xs leading-relaxed text-muted-foreground', !stacked && 'sm:hidden')}>{words.join(' · ')}</span>
        {stacked ? null : (
          <>
            <span className={cn(CELL_CLASS, COLUMN_WIDTHS.items, 'text-foreground')}>
              {agenda.itemCount}
              <span className="sr-only"> {countedNoun(agenda.itemCount, 'punct', 'puncte')}</span>
            </span>
            <span className={cn(CELL_CLASS, COLUMN_WIDTHS.bills, agenda.namedBillCount > 0 ? 'text-foreground' : 'text-muted-foreground')}>
              {agenda.namedBillCount}
              <span className="sr-only"> {countedNoun(agenda.namedBillCount, 'proiect', 'proiecte')}</span>
            </span>
            <span className={cn(CELL_CLASS, COLUMN_WIDTHS.transcripts, transcripts > 0 ? 'text-foreground' : 'text-muted-foreground')}>
              {transcripts > 0 ? transcripts : '–'}
              <span className="sr-only"> {transcripts > 0 ? countedNoun(transcripts, 'stenogramă', 'stenograme') : 'nicio stenogramă'}</span>
            </span>
            <span className={cn(CELL_CLASS, COLUMN_WIDTHS.approved, 'text-xs text-muted-foreground')}>
              {agenda.approvedDate === undefined ? 'nepublicată' : formatDayShort(agenda.approvedDate)}
              <span className="sr-only"> {agenda.approvedDate === undefined ? '(data aprobării)' : '(aprobată)'}</span>
            </span>
          </>
        )}
      </Link>
    </li>
  )
}

// ── states ───────────────────────────────────────────────────────────────────

/** Rows not read yet, in the height of the rows that replace them. */
export function AgendaRowsPending({ rows = 8, stacked = false }: { readonly rows?: number; readonly stacked?: boolean }) {
  return (
    <div className={LEDGER_LIST_CLASS} aria-busy="true" aria-label="Se încarcă ordinile de zi">
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className={cn('flex h-16 items-center px-1', !stacked && 'sm:h-11')}>
          <span className="h-3 w-48 max-w-full animate-pulse rounded-sm bg-muted" />
        </div>
      ))}
    </div>
  )
}

/** A read that failed: says so and offers the retry. A failed read never prints "there are none". */
export function AgendaLoadError({ what = 'Ordinile de zi', onRetry }: { readonly what?: string; readonly onRetry: () => void }) {
  return (
    <div role="alert" className="space-y-3 border-y border-border/70 py-4 text-sm text-muted-foreground">
      <p>{what} nu s-au încărcat. O eroare de citire nu înseamnă că nu există.</p>
      <button type="button" onClick={onRetry} className="inline-flex min-h-11 items-center rounded-sm border px-3 text-sm font-medium text-foreground transition-colors hover:bg-muted">
        Încearcă din nou
      </button>
    </div>
  )
}

export const EMPTY_CLASS = 'border-y border-border/70 py-4 text-sm text-muted-foreground'

// ── pages ────────────────────────────────────────────────────────────────────

const PAGE_LINK_CLASS = 'inline-flex min-h-11 items-center gap-1 rounded-sm border px-3 text-sm font-medium text-foreground transition-colors hover:bg-muted'

/**
 * The pages of the list: which page this is, and links to the one before and the one after, so a page can be
 * shared. For a reader who is not signed in the next page is the sign-in control (owner, 1 December 2026).
 */
export function AgendaPager({ read }: { readonly read: AgendaListRead }) {
  if (read.lastPage <= 1) return null
  return (
    <nav aria-label="Paginile listei" className="mt-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <p className="text-sm text-muted-foreground">
        Pagina <span className="tabular-nums text-foreground">{read.page}</span> din <span className="tabular-nums">{read.lastPage}</span>
      </p>
      <div className="flex flex-wrap items-center gap-2">
        {read.page > 1 ? (
          <AgendaLink patch={{ pagina: read.page > 2 ? read.page - 1 : undefined }} toTop className={PAGE_LINK_CLASS}>
            <ChevronLeft aria-hidden="true" className="size-4" />
            Pagina anterioară
          </AgendaLink>
        ) : null}
        {read.gate === 'sign-in' || read.gate === 'renew' ? (
          <SignInToSeeMore state={read.gate} />
        ) : read.page < read.lastPage && read.gate === 'open' ? (
          <AgendaLink patch={{ pagina: read.page + 1 }} toTop className={PAGE_LINK_CLASS}>
            Pagina următoare
            <ChevronRight aria-hidden="true" className="size-4" />
          </AgendaLink>
        ) : null}
      </div>
    </nav>
  )
}

// ── the list ─────────────────────────────────────────────────────────────────

/**
 * The agendas of one page, latest first as the API serves them, with every state told apart: loading, failed (with
 * a retry), refused (sign in), served but empty (with and without filters), and the rows. `skip` leaves out an
 * agenda already shown above the list.
 */
export function AgendaLedger({ read, skip }: { readonly read: AgendaListRead; readonly skip?: string }) {
  const rows = skip === undefined ? read.agendas : read.agendas.filter((agenda) => agenda.agendaKey !== skip)
  if (read.isLoading) return <AgendaRowsPending />
  if (read.isRefused) return <SignInToSeeMore state={read.gate === 'renew' ? 'renew' : 'sign-in'} />
  if (read.isFailed && read.agendas.length === 0) return <AgendaLoadError onRetry={read.retry} />
  // The count line above already says "none" and clears the filters: here, what to try next, or nothing more.
  if (read.agendas.length === 0) {
    if (read.hasQuery) return <p className={EMPTY_CLASS}>Căutarea citește titlul ordinii de zi, adică data ședinței: de exemplu „decembrie 2019”. Un proiect se caută în lista „Proiecte”.</p>
    return read.hasFilters ? null : <p className={EMPTY_CLASS}>Nicio ordine de zi în lista servită.</p>
  }
  return (
    <div>
      <AgendaLedgerHead />
      <ol className={LEDGER_LIST_CLASS}>
        {rows.map((agenda) => (
          <AgendaRow key={agenda.agendaKey} agenda={agenda} />
        ))}
      </ol>
      <AgendaPager read={read} />
    </div>
  )
}
