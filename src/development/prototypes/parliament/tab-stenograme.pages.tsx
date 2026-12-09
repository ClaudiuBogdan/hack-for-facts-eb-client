import { useMemo, useState, type ReactNode } from 'react'
import { CalendarDays, ChevronDown, Info } from 'lucide-react'
import { usePagingGate } from '@/components/auth/use-paging-gate'
import { useParliamentSpeeches } from '@/features/parliament/hooks/use-parliament-data'
import { countedNoun } from '@/features/parliament/lib/list-surface-theme'
import { buildParliamentSpeechesFilter, expectedSearchDepth } from '@/features/parliament/lib/parliament-speeches-filter'
import { classifyStenogramFailure } from '@/features/parliament/lib/parliament-stenogram-error'
import { buildStenogramSessionsFilter } from '@/features/parliament/lib/parliament-stenogram-filter'
import { formatStenogramTotal } from '@/features/parliament/lib/stenogram-presentation'
import { HubInfoNote } from '@/features/statistics/components/hub/hub-info-note'
import { isAuthRequired } from '@/lib/api/auth-required'
import { cn } from '@/lib/utils'
import { TabLink, TabPage } from './tabs.shared'
import { ActivityBand, ArchiveStrip } from './tab-stenograme.calendar'
import { ActiveChips, FilterSheet, Toolbar } from './tab-stenograme.controls'
import { isoOf, monthBounds, useSittings, useStenoModel, type StenoModel } from './tab-stenograme.model'
import { ListEmpty, ListFailed, ListFoot, ListPending, SittingJournal, SittingLines, SpeechGroups } from './tab-stenograme.rows'

/**
 * The Stenograme tab, three ways. All three keep today's two views, filters and address keys, and share the bar,
 * the filter sheet and the speech rows; they differ in how the sittings are laid out and how a date is reached.
 *
 *   a  Rânduri   one line per sitting under its month; the calendar of days opens from the list's head
 *   b  Jurnal    one row per day, a column per assembly; the same calendar
 *   c  Arhivă    the lines of (a), with the archive on the page: the years, then the chosen year's months
 */

export type StenoVariant = 'a' | 'b' | 'c'

/** A first page three times today's: a row is a line, so thirty sittings are shorter than today's ten cards. */
const PAGE_SIZE = 30
/** One chosen month fits one page: the busiest months sampled (September and November 2005) hold 46 sittings. */
const MONTH_PAGE_SIZE = 50

const CALENDAR_ID = 'proto-steno-calendar'

function About() {
  return (
    <HubInfoNote label="Despre stenograme">
      <p>Fiecare ședință se poate citi integral, în ordinea din stenograma oficială. Treceți la intervenții dacă vă interesează cine a spus ceva anume, indiferent de ședință.</p>
      <p>Nu toate ședințele au stenograma publicată. Unde scrie „Doar linkul oficial”, păstrăm ședința și adresa ei la sursă, dar textul dezbaterii nu este servit aici; nu înseamnă că ședința nu a avut loc.</p>
      <p>Linkurile către senat.ro deschid lista stenogramelor Senatului, nu ședința exactă. Un total „peste 10.000” este o estimare.</p>
      <p>Calendarul și cifrele de sub luni numără zilele cu intervenții consemnate: o ședință păstrată doar ca link oficial nu apare în ele.</p>
    </HubInfoNote>
  )
}

/** The list's head line: how many rows the filters leave, then the calendar's opener and the note about the data. */
function HeadLine({ children, calendar }: { readonly children: ReactNode; readonly calendar?: { readonly open: boolean; readonly onToggle: () => void } }) {
  return (
    <div className="mt-2 flex min-h-11 items-center justify-between gap-3">
      <p aria-live="polite" className="min-w-0 text-sm text-muted-foreground" data-steno-count>
        {children}
      </p>
      <div className="flex shrink-0 items-center gap-1">
        {calendar ? (
          <button type="button" aria-expanded={calendar.open} aria-controls={CALENDAR_ID} onClick={calendar.onToggle} className="inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 px-1 text-sm text-muted-foreground transition-colors hover:text-foreground">
            <CalendarDays aria-hidden="true" className="size-4" />
            {/* On a phone the icon alone, so the count beside it keeps one line. */}
            <span className="sr-only sm:not-sr-only">Calendar</span>
            <ChevronDown aria-hidden="true" className={cn('size-4 transition-transform', calendar.open && 'rotate-180')} />
          </button>
        ) : null}
        <About />
      </div>
    </div>
  )
}

/** The calendar of days is today's panel; it opens under the head line, above the rows it filters. */
function useCalendar(model: StenoModel, offered: boolean) {
  const [open, setOpen] = useState(Boolean(model.selectedDay))
  // The aggregate has no availability field: with that filter on, the days would describe another list (today's rule).
  const applies = offered && (model.view === 'interventii' || model.search.disponibilitate === undefined)
  return {
    control: applies ? { open, onToggle: () => setOpen((value) => !value) } : undefined,
    band: applies && open ? <ActivityBand model={model} id={CALENDAR_ID} /> : null,
  }
}

// ───────────────────────────────────────────────────────── sittings ──

function Sittings({ model, variant, wholeMonth }: { readonly model: StenoModel; readonly variant: StenoVariant; readonly wholeMonth: boolean }) {
  const filter = useMemo(() => buildStenogramSessionsFilter(model.search), [model.search])
  const pageSize = variant === 'c' && wholeMonth ? MONTH_PAGE_SIZE : PAGE_SIZE
  const { data, isLoading, isError, error, refetch, hasNextPage, isFetchingNextPage, fetchNextPage } = useSittings(filter, model.q, pageSize)
  const calendar = useCalendar(model, variant !== 'c')
  const pages = data?.pages ?? []
  const sessions = pages.flatMap((page) => page.sessions)
  const first = pages[0]
  // An anonymous reader gets the first page; a refused next page keeps the rows and shows the sign-in control.
  const gate = usePagingGate({ hasMore: hasNextPage, error })
  const refused = isError && isAuthRequired(error) && sessions.length > 0
  const failure = isError && !refused ? classifyStenogramFailure(error) : null
  const filtered = model.activeCount > 0 || Boolean(model.q)
  const camera = model.search.camera

  return (
    <>
      <HeadLine calendar={calendar.control}>
        {first ? (
          <>
            <span className="font-semibold tabular-nums text-foreground">{formatStenogramTotal(first.total, first.totalEstimated, 'ro')}</span> {countedNoun(first.total, 'ședință', 'ședințe')}
            {first.total > 1 ? <span className="hidden sm:inline">, cele mai recente primele</span> : null}
          </>
        ) : null}
      </HeadLine>
      {calendar.band}
      <ActiveChips model={model} periodOnBar={variant === 'c' && wholeMonth} />
      {isLoading ? (
        <ListPending label="Se încarcă lista de ședințe" />
      ) : failure ? (
        failure.kind === 'search_unavailable' ? (
          // The text search over sittings has its own index; when it is down, that is said, never "no sittings".
          <ListFailed title="Căutarea în textul ședințelor nu este disponibilă acum." onRetry={() => void refetch()}>
            <p>Lista de ședințe nu a putut fi căutată după text. Ședințele există; căutarea în intervenții merge separat.</p>
            <p>
              <TabLink patch={{ view: 'interventii', disponibilitate: undefined }} className="inline-flex min-h-11 items-center font-medium text-foreground underline underline-offset-4 sm:min-h-0">
                Caută „{model.q}” în intervenții<span aria-hidden="true">&nbsp;→</span>
              </TabLink>
            </p>
          </ListFailed>
        ) : (
          <ListFailed title="Lista de ședințe nu s-a încărcat." onRetry={failure.retryable ? () => void refetch() : undefined} />
        )
      ) : sessions.length === 0 || !first ? (
        <ListEmpty onClear={filtered ? model.clearAll : undefined}>{filtered ? 'Nicio ședință nu corespunde criteriilor selectate.' : 'Nu există stenograme publicate.'}</ListEmpty>
      ) : (
        <>
          {variant === 'b' ? (
            <SittingJournal sessions={sessions} chamber={camera ? (camera === 'camera' ? 'camera_deputatilor' : camera) : undefined} />
          ) : (
            <SittingLines sessions={sessions} monthHeadings={!(variant === 'c' && wholeMonth)} />
          )}
          <ListFoot gate={gate} hasMore={hasNextPage} isFetching={isFetchingNextPage} onMore={() => void fetchNextPage()} moreLabel={`Următoarele ${String(pageSize)} de ședințe`} />
        </>
      )}
    </>
  )
}

// ───────────────────────────────────────────────────── interventions ──

/**
 * How deep the words were searched, in one line under the count (the server's answer; a guess only until it
 * comes). Where only titles and summaries were searched, the line offers the step that reaches the full text: the
 * last three months of the year shown.
 */
function DepthLine({ model, depth }: { readonly model: StenoModel; readonly depth: 'TITLE_SUMMARY' | 'FULL_TEXT' }) {
  const today = isoOf(new Date())
  const yearEnd = `${String(model.year)}-12-31`
  const to = today < yearEnd ? today : yearEnd
  const start = new Date(`${to}T00:00:00Z`)
  start.setUTCDate(start.getUTCDate() - 91)
  const yearStart = `${String(model.year)}-01-01`
  const from = isoOf(start) < yearStart ? yearStart : isoOf(start)
  return (
    <p role="note" className="flex items-start gap-2 border-y py-3 text-sm leading-relaxed text-muted-foreground">
      <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
      {depth === 'FULL_TEXT' ? (
        <span>
          Căutarea include <span className="font-medium text-foreground">textul integral</span> al intervențiilor, acolo unde stenograma a fost încărcată.
        </span>
      ) : (
        <span>
          Căutarea acoperă doar <span className="font-medium text-foreground">titlurile și rezumatele</span>. Textul integral se caută pentru un vorbitor sau pe cel mult 3 luni:{' '}
          <TabLink patch={{ from, to }} className="font-medium text-foreground underline underline-offset-4">
            caută în ultimele 3 luni din {model.year}
          </TabLink>
          .
        </span>
      )}
    </p>
  )
}

function Speeches({ model, variant, wholeMonth }: { readonly model: StenoModel; readonly variant: StenoVariant; readonly wholeMonth: boolean }) {
  const filter = useMemo(() => buildParliamentSpeechesFilter(model.search, { year: model.year }), [model.search, model.year])
  const { data, isLoading, isError, error, refetch, hasNextPage, isFetchingNextPage, fetchNextPage } = useParliamentSpeeches(filter, model.q)
  const calendar = useCalendar(model, variant !== 'c')
  const pages = data?.pages ?? []
  const speeches = pages.flatMap((page) => page.speeches)
  const first = pages[0]
  const gate = usePagingGate({ hasMore: hasNextPage, error })
  const refused = isError && isAuthRequired(error) && speeches.length > 0
  const failure = isError && !refused ? classifyStenogramFailure(error) : null
  const filtered = model.activeCount > 0 || Boolean(model.q)
  const depth = first?.searchDepth ?? expectedSearchDepth(model.search)
  // With a speaker and no period, the list is the speaker's whole record: the year shown on the bar does not bound it.
  const allYears = Boolean(model.search.vorbitor) && !model.search.from && !model.search.to

  return (
    <>
      <HeadLine calendar={calendar.control}>
        {first ? (
          <>
            <span className="font-semibold tabular-nums text-foreground">{formatStenogramTotal(first.total, first.totalEstimated, 'ro')}</span> {countedNoun(first.total, 'intervenție', 'intervenții')}
            {allYears ? ', din toți anii' : null}
            {first.total > 1 ? <span className="hidden sm:inline">, cele mai recente primele</span> : null}
          </>
        ) : null}
      </HeadLine>
      {calendar.band}
      {model.q && !isLoading && !failure ? <DepthLine model={model} depth={depth} /> : null}
      <ActiveChips model={model} periodOnBar={variant === 'c' && wholeMonth} />
      {isLoading ? (
        <ListPending label="Se încarcă lista de intervenții" />
      ) : failure ? (
        <ListFailed title="Lista de intervenții nu s-a încărcat." onRetry={failure.retryable ? () => void refetch() : undefined} />
      ) : speeches.length === 0 || !first ? (
        <ListEmpty onClear={filtered ? model.clearAll : undefined}>{filtered ? 'Nicio intervenție nu corespunde criteriilor selectate.' : `Nu există intervenții consemnate pentru anul ${String(model.year)}.`}</ListEmpty>
      ) : (
        <>
          <SpeechGroups speeches={speeches} />
          <ListFoot gate={gate} hasMore={hasNextPage} isFetching={isFetchingNextPage} onMore={() => void fetchNextPage()} moreLabel="Următoarele 20 de intervenții" />
        </>
      )}
    </>
  )
}

// ──────────────────────────────────────────────────────── the page ──

/** `from` and `to` are the first and the last day of one month: the archive's month cell shows it, no chip needed. */
function isWholeMonth(from: string | undefined, to: string | undefined): boolean {
  if (!from || !to || from.slice(0, 7) !== to.slice(0, 7)) return false
  const bounds = monthBounds(Number(from.slice(0, 4)), Number(from.slice(5, 7)))
  return bounds.from === from && bounds.to === to
}

export function StenogramePage({ variant }: { readonly variant: StenoVariant }) {
  const model = useStenoModel()
  const [filtersOpen, setFiltersOpen] = useState(false)
  const wholeMonth = isWholeMonth(model.search.from, model.search.to)
  return (
    <TabPage section="stenograme">
      <Toolbar model={model} withYear={variant !== 'c'} onOpenFilters={() => setFiltersOpen(true)} />
      {variant === 'c' ? <ArchiveStrip model={model} /> : null}
      {/* The chips stand under the calendar and the depth line, just above the rows: a day clicked in the calendar, or
          the "ultimele 3 luni" link, adds a chip, and nothing above a clicked control may move. */}
      {model.view === 'sedinte' ? <Sittings model={model} variant={variant} wholeMonth={wholeMonth} /> : <Speeches model={model} variant={variant} wholeMonth={wholeMonth} />}
      <p className="mt-8 text-xs leading-relaxed text-muted-foreground">Sursa: stenogramele publicate de Camera Deputaților (cdep.ro) și de Senat (senat.ro). Fiecare rând duce și la pagina oficială.</p>
      <FilterSheet model={model} open={filtersOpen} onOpenChange={setFiltersOpen} />
    </TabPage>
  )
}
