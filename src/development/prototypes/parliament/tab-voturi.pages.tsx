import { useState, type ReactNode } from 'react'
import { CalendarDays } from 'lucide-react'
import { useParliamentFreshness } from '@/features/parliament/hooks/use-parliament-data'
import { formatSyncDate } from '@/features/parliament/lib/formatting'
import { countedNoun, formatParliamentTotal } from '@/features/parliament/lib/list-surface-theme'
import { HubInfoNote } from '@/features/statistics/components/hub/hub-info-note'
import { useWindowSize } from '@/hooks/useWindowSize'
import { cn } from '@/lib/utils'
import type { ParliamentVotesSearch } from '@/schemas/parliament'
import { TabLink, TabPage, useTabSearch } from './tabs.shared'
import { DayStrip, VotesCalendar, dayCount, useVoteDays, type VoteDay } from './tab-voturi.calendar'
import { ActiveFilters, ChamberSegments, FilterButton, GroupRule, VotesFilterFields, VotesFilterSheet, VotesSearchField, panelFilterCount } from './tab-voturi.filters'
import { ChamberSections, ListEmpty, ListFailed, ListFoot, ListPending, VoteRegister, VoteRows, VoteTable, useVotesList, type VotesList } from './tab-voturi.rows'
import { EVERY_FILTER_CLEARED, activeFilters, isDateOrder, longDay, shortDay, sortOf, useVotesState, type VotesPatch } from './tab-voturi.state'

/**
 * The three designs of the votes list, each under the shared frame (`TabPage`): the bar, the title, then this.
 *
 *   A  the register: votes under their day and chamber, the chamber as buttons, the rest in a panel
 *   B  the table: four counts in columns, every filter in sight beside it
 *   C  day by day: one voting day at a time, the days as a row to step through
 */

/** An anonymous reader has the first page only, so the first page is a long one: fifty votes (today: ten). */
const PAGE_SIZE = 50
/** A day is read whole when it fits a page (the API's largest). */
const DAY_PAGE_SIZE = 100

const BAND_TITLE_CLASS = 'text-2xl font-semibold tracking-tight text-foreground sm:text-3xl'

type Change = (changes: VotesPatch) => void

function scrollToList() {
  document.querySelector('[data-votes-top]')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

/** The source, said once for the page, with what stood in the tall head and in „Despre aceste date și surse". */
function SourceLine() {
  const freshness = useParliamentFreshness()
  const loaded = freshness.data?.lastLoadedAt
  const loadedText = loaded && !Number.isNaN(new Date(loaded).getTime()) ? formatSyncDate(loaded) : null
  return (
    <p className="mt-10 text-sm text-muted-foreground" data-votes-source>
      Surse: <span className="font-medium text-foreground">cdep.ro</span>, <span className="font-medium text-foreground">senat.ro</span>
      {loadedText ? `, date încărcate la ${loadedText}` : null}{' '}
      <HubInfoNote label="Despre aceste date">
        <p>Un rând este o divizare: o singură chemare la vot din plen. Ședințele comune ale celor două Camere apar sub numele „Camerele reunite".</p>
        <p>Degetul în sus numără voturile „pentru", cel în jos voturile „împotrivă"; partea mai mare este scrisă îngroșat. Asta nu spune dacă un proiect a fost adoptat: votul poate fi pe un raport de respingere sau pe un amendament.</p>
        <p>Titlurile sunt cele publicate de fiecare Cameră. Un total de peste 10.000 este o estimare.</p>
      </HubInfoNote>
    </p>
  )
}

/** Today's calendar under the list it filters: a chosen day joins the filters and the page returns to the rows. */
function CalendarBand({ search, change }: { readonly search: ParliamentVotesSearch; readonly change: Change }) {
  const day = search.from && search.from === search.to ? search.from : undefined
  return (
    <section aria-labelledby="proto-votes-calendar" className="mt-12 border-t pt-8">
      <h2 id="proto-votes-calendar" className={BAND_TITLE_CLASS}>
        Când a votat Parlamentul
      </h2>
      <p className="mt-3 max-w-[56ch] text-base leading-relaxed text-muted-foreground">Voturile din plen pe zile, în ultimele 12 luni, cu filtrele de mai sus. Alege o zi ca să îi vezi voturile.</p>
      <div className="mt-5">
        <VotesCalendar
          search={search}
          onDay={(picked) => {
            change({ from: picked, to: picked })
            scrollToList()
          }}
          cta={
            day ? (
              <button type="button" onClick={() => change({ from: undefined, to: undefined })} className="mt-4 inline-flex min-h-11 items-center rounded-sm border px-3 text-sm font-medium text-foreground hover:bg-muted sm:min-h-9">
                Renunță la ziua aleasă ({shortDay(day)})
              </button>
            ) : (
              <p className="mt-4 text-sm text-muted-foreground">Ziua aleasă se adaugă la filtre; celelalte rămân active.</p>
            )
          }
        />
      </div>
    </section>
  )
}

/**
 * Day headings stand over a date order with no title search. A search finds a vote here and a vote there: a
 * heading over each would be three lines for one vote, so its rows say their own date and chamber.
 */
function grouped(search: ParliamentVotesSearch): boolean {
  return isDateOrder(search) && !search.q
}

function clearAll(search: ParliamentVotesSearch, change: Change): (() => void) | undefined {
  return activeFilters(search).length > 0 ? () => change(EVERY_FILTER_CLEARED) : undefined
}

/** The list's states in one place: reading, failed, none, or the rows (`children`) and the closing line. */
function ListStates({ list, onClear, foot = true, children }: { readonly list: VotesList; readonly onClear: (() => void) | undefined; readonly foot?: boolean; readonly children: ReactNode }) {
  if (list.isLoading) return <ListPending />
  if (list.failed) return <ListFailed onRetry={list.retry} />
  if (list.votes.length === 0) return <ListEmpty onClear={onClear} />
  return (
    <>
      {children}
      {foot ? <ListFoot list={list} /> : null}
    </>
  )
}

// ── A: the register ─────────────────────────────────────────────────────────

/**
 * Votes under their day, and within a day under the chamber that voted: neither is repeated on every row. The
 * search and the chamber are on the page; kind, result, period, a group's position and the order are in the
 * panel. The calendar follows the list.
 */
export function RegisterDesign() {
  const { search, change } = useVotesState(PAGE_SIZE)
  const list = useVotesList(search)
  const [open, setOpen] = useState(false)
  const show = { chamber: false, period: true } as const
  return (
    <TabPage section="voturi">
      <div className="flex scroll-mt-16 flex-col gap-3 lg:flex-row lg:items-center" data-votes-top>
        <div className="flex min-w-0 gap-2 lg:contents">
          <VotesSearchField value={search.q} onCommit={(q) => change({ q })} className="flex-1 lg:order-1" />
          <FilterButton count={panelFilterCount(search, show)} onClick={() => setOpen(true)} compact className="lg:order-3" />
        </div>
        <ChamberSegments search={search} change={change} className="lg:order-2" />
      </div>
      <ActiveFilters search={search} change={change} skip={{ chamber: true, q: true }} className="mt-3" />
      <div className="mt-5" data-votes-list>
        <ListStates list={list} onClear={clearAll(search, change)}>
          {grouped(search) ? <VoteRegister votes={list.votes} byChamber={!search.chamber} /> : <VoteRows votes={list.votes} withChamber={!search.chamber} />}
        </ListStates>
      </div>
      <CalendarBand search={search} change={change} />
      <SourceLine />
      <VotesFilterSheet open={open} onOpenChange={setOpen} search={search} change={change} show={show} total={list.total} totalEstimated={list.totalEstimated} />
    </TabPage>
  )
}

// ── B: the table ────────────────────────────────────────────────────────────

/**
 * The four counts in columns and every filter in sight: from `lg` the panel's fields stand beside the table as a
 * rail that stays while the rows scroll; below `lg` they are in the sheet. A date is printed once per day.
 */
export function TableDesign() {
  const { search, change } = useVotesState(PAGE_SIZE)
  const list = useVotesList(search)
  const [open, setOpen] = useState(false)
  const { width } = useWindowSize()
  // The rail's reads (the kinds' counts, the groups' names) are made only where the rail is drawn.
  const wide = width >= 1024
  const show = { chamber: true, period: true } as const
  const onClear = clearAll(search, change)
  const order = sortOf(search)
  return (
    <TabPage section="voturi">
      <div className="flex scroll-mt-16 gap-2" data-votes-top>
        <VotesSearchField value={search.q} onCommit={(q) => change({ q })} className="flex-1" />
        <FilterButton count={panelFilterCount(search, show)} onClick={() => setOpen(true)} compact className="lg:hidden" />
      </div>
      {/* Beside the rail the fields themselves show what is in force; without it, the removable entries do. */}
      <ActiveFilters search={search} change={change} skip={{ q: true }} className="mt-3 lg:hidden" />
      <div className="mt-5 lg:grid lg:grid-cols-[17rem_minmax(0,1fr)] lg:gap-8">
        <aside aria-label="Filtre" className="hidden lg:sticky lg:top-16 lg:block lg:max-h-[calc(100vh-5rem)] lg:self-start lg:overflow-y-auto lg:pr-2" data-votes-rail>
          {wide ? (
            <>
              <VotesFilterFields search={search} change={change} show={{ ...show, narrow: true }} />
              <button type="button" onClick={() => change({ ...EVERY_FILTER_CLEARED, q: search.q })} disabled={panelFilterCount(search, show) === 0} className="mt-4 inline-flex min-h-10 w-full items-center justify-center border px-3 text-sm hover:bg-muted disabled:opacity-40">
                Șterge filtrele
              </button>
            </>
          ) : null}
        </aside>
        <div className="min-w-0" data-votes-list>
          {/* Beside the rail, not above it: a group picked in the rail must not push the rail down. */}
          <GroupRule search={search} className="mb-3 hidden lg:block" />
          <ListStates list={list} onClear={onClear}>
            <VoteTable votes={list.votes} withChamber={!search.chamber} newestFirst={isDateOrder(search) ? order === 'voteDate_desc' : undefined} onToggleOrder={() => change({ ordine: order === 'voteDate_desc' ? 'voteDate_asc' : undefined })} />
          </ListStates>
        </div>
      </div>
      <CalendarBand search={search} change={change} />
      <SourceLine />
      {wide ? null : <VotesFilterSheet open={open} onOpenChange={setOpen} search={search} change={change} show={show} total={list.total} totalEstimated={list.totalEstimated} />}
    </TabPage>
  )
}

// ── C: day by day ───────────────────────────────────────────────────────────

/** One voting day, read whole when it fits a page: its count, its votes under each chamber, and the days beside it. */
function DayVotes({ search, day, info, older, newer, onClear }: { readonly search: ParliamentVotesSearch; readonly day: string; readonly info: VoteDay | undefined; readonly older: VoteDay | undefined; readonly newer: VoteDay | undefined; readonly onClear: (() => void) | undefined }) {
  const list = useVotesList({ ...search, from: day, to: day })
  const whole = !list.isLoading && !list.failed && !list.hasMore
  return (
    <section aria-labelledby="proto-votes-day" className="mt-6">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 border-b pb-2">
        <h2 id="proto-votes-day" className={BAND_TITLE_CLASS}>
          {longDay(day)}
        </h2>
        <p className="text-sm text-muted-foreground" data-votes-count>
          {list.total !== undefined ? `${formatParliamentTotal(list.total, list.totalEstimated)} ${countedNoun(list.total, 'vot', 'voturi')}` : info ? dayCount(info) : null}
          {info && !info.settled ? (
            <>
              , zi încă neconfirmată{' '}
              <HubInfoNote label="Despre zilele neconfirmate">
                <p>Voturile acestei zile au fost citite o dată și nu au fost încă verificate din nou după încheierea ședinței. Numărul este cel puțin acesta; pot apărea voturi în plus. În rândul de zile, un „+" după număr spune același lucru.</p>
              </HubInfoNote>
            </>
          ) : null}
        </p>
      </div>
      <div className="mt-1" data-votes-list>
        <ListStates list={list} onClear={onClear} foot={!whole}>
          <ChamberSections votes={list.votes} byChamber={!search.chamber} counted={whole} />
        </ListStates>
      </div>
      <nav aria-label="Alte zile cu voturi" className="mt-6 flex flex-wrap justify-between gap-x-6 gap-y-1 text-sm">
        {older ? (
          <TabLink patch={{ from: older.date, to: older.date }} keepScroll={false} className="inline-flex min-h-11 items-center font-medium text-foreground underline-offset-4 hover:underline">
            <span aria-hidden="true">←&nbsp;</span>
            {longDay(older.date)}
          </TabLink>
        ) : (
          <span />
        )}
        {newer ? (
          <TabLink patch={{ from: newer.date, to: newer.date }} keepScroll={false} className="inline-flex min-h-11 items-center font-medium text-foreground underline-offset-4 hover:underline">
            {longDay(newer.date)}
            <span aria-hidden="true">&nbsp;→</span>
          </TabLink>
        ) : null}
      </nav>
    </section>
  )
}

/** A search or a period runs over every day: the register, as in design A. */
function AcrossDays({ search, change }: { readonly search: ParliamentVotesSearch; readonly change: Change }) {
  const list = useVotesList(search)
  return (
    <div className="mt-5">
      <p className="text-sm text-muted-foreground">
        {search.from || search.to ? 'Rezultate din perioada aleasă.' : 'Rezultate din toate zilele.'}{' '}
        <button type="button" onClick={() => change({ q: undefined, from: undefined, to: undefined })} className="-my-3 inline-flex min-h-11 items-center font-medium text-foreground underline underline-offset-4">
          Înapoi la zile
        </button>
      </p>
      <div className="mt-3" data-votes-list>
        <ListStates list={list} onClear={clearAll(search, change)}>
          {grouped(search) ? <VoteRegister votes={list.votes} byChamber={!search.chamber} /> : <VoteRows votes={list.votes} withChamber={!search.chamber} />}
        </ListStates>
      </div>
    </div>
  )
}

/**
 * One voting day at a time. The days with votes are a row to step through (the latest opens first); the
 * twelve-month calendar opens under it. A search or a period leaves the day and lists across days.
 */
export function DayDesign() {
  const { search, change } = useVotesState(DAY_PAGE_SIZE)
  const raw = useTabSearch()
  const [open, setOpen] = useState(false)
  const calendarOpen = raw.calendar === 'deschis'
  const acrossDays = Boolean(search.q) || search.from !== search.to
  const days = useVoteDays(search)
  const chosen = !acrossDays && search.from ? search.from : undefined
  const day = chosen ?? days.days[0]?.date
  const at = day ? days.days.findIndex((entry) => entry.date === day) : -1
  const show = { chamber: true, period: true } as const
  const onClear = clearAll(search, change)
  // With all chambers, a group's position is searched within a period. Picked while a day is on screen, it is
  // searched in that day: the day is written to the address in the same step, so the reader stays on it.
  const changeInDay = (changes: VotesPatch) => change(changes.grupVot && day && !acrossDays && !search.from ? { ...changes, from: day, to: day } : changes)
  return (
    <TabPage section="voturi">
      <div className="flex scroll-mt-16 gap-2" data-votes-top>
        {/* A search runs over every day: the day on screen is left with the first letter typed. */}
        <VotesSearchField value={search.q} onCommit={(q) => change(q && !acrossDays ? { q, from: undefined, to: undefined } : { q })} className="flex-1" />
        <FilterButton count={panelFilterCount(search, { chamber: true, period: acrossDays })} onClick={() => setOpen(true)} compact />
      </div>
      <ActiveFilters search={search} change={change} skip={{ q: true, period: !acrossDays }} className="mt-3" />
      {acrossDays ? (
        <AcrossDays search={search} change={change} />
      ) : (
        <>
          <div className="mt-3 flex gap-2">
            {days.isLoading ? (
              <div className="h-11 flex-1 animate-pulse rounded-sm bg-muted/60" aria-hidden="true" />
            ) : days.days.length > 0 ? (
              <DayStrip days={days.days} selected={day} />
            ) : (
              <p className="flex min-h-11 flex-1 items-center text-sm text-muted-foreground">{days.isError ? 'Zilele cu voturi nu au putut fi încărcate.' : 'Nicio zi cu voturi în ultimele 12 luni, cu filtrele alese.'}</p>
            )}
            <TabLink patch={{ calendar: calendarOpen ? undefined : 'deschis' }} className={cn('inline-flex h-11 min-w-11 shrink-0 items-center justify-center gap-2 border px-3 text-sm font-medium transition-colors', calendarOpen ? 'border-foreground bg-foreground text-background' : 'bg-background text-foreground hover:bg-muted')}>
              <CalendarDays aria-hidden="true" className="size-4" />
              <span className="sr-only sm:not-sr-only">Calendar</span>
            </TabLink>
          </div>
          {calendarOpen ? (
            <div className="mt-4 border-y py-4">
              <VotesCalendar search={search} onDay={(picked) => change({ from: picked, to: picked })} cta={<p className="mt-4 text-sm text-muted-foreground">Alege o zi ca să îi vezi voturile.</p>} />
            </div>
          ) : null}
          {day ? (
            <DayVotes search={search} day={day} info={at >= 0 ? days.days[at] : undefined} older={at >= 0 ? days.days[at + 1] : undefined} newer={at > 0 ? days.days[at - 1] : undefined} onClear={onClear} />
          ) : days.isLoading ? (
            <div className="mt-6">
              <ListPending />
            </div>
          ) : days.isError ? (
            <div className="mt-6">
              <ListFailed onRetry={days.retry} />
            </div>
          ) : (
            <div className="mt-6">
              <ListEmpty onClear={onClear}>Nicio zi cu voturi în ultimele 12 luni, cu filtrele alese. Pentru voturi mai vechi, alege o perioadă în filtre.</ListEmpty>
            </div>
          )}
        </>
      )}
      <SourceLine />
      <VotesFilterSheet open={open} onOpenChange={setOpen} search={search} change={changeInDay} show={show} total={undefined} totalEstimated={false} count={panelFilterCount(search, { chamber: true, period: acrossDays })} />
    </TabPage>
  )
}
