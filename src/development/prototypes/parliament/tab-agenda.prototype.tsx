import type { PrototypeDefinition } from '@/development/harness/entry'
import { useParliamentAgendas } from '@/features/parliament/hooks/use-parliament-data'
import { HUB_CAPTION_CLASS } from '@/features/statistics/components/hub/hub-chrome'
import { cn } from '@/lib/utils'
import { MonthOfAgendas, MonthPanel, latestMonthOf } from './tab-agenda.calendar'
import { NewestAgenda } from './tab-agenda.feature'
import { AgendaAbout, AgendaCount, AgendaLedger, AgendaLink, AgendaToolbar, useAgendaList, useAgendaTabState, type AgendaTabState } from './tab-agenda.parts'
import { TabPage } from './tabs.shared'

/**
 * The "Ordinea de zi" tab, three designs on the list's real reads. Rationale and pictures:
 * agent-sessions/client-parliament-20261208/design-tabs/agenda/.
 *
 *   /development/parliament/tab-agenda?v=a   the archive as a ledger: one line an agenda, figures in columns
 *   /development/parliament/tab-agenda?v=b   the newest agenda opened (its first points, bills linked), then the ledger
 *   /development/parliament/tab-agenda?v=c   a month of sitting days and that month's agendas
 *
 * Today's keys work in all three: `pagina`, `an`, `q`. The calendar adds `luna=YYYY-MM`.
 */

/** A: the list and nothing else. The newest agenda is the first row, not a card above the rows. */
function Ledger() {
  const state = useAgendaTabState()
  const read = useAgendaList(state)
  return (
    <TabPage section="agenda">
      <AgendaToolbar q={state.q} year={state.year}>
        <AgendaCount total={read.total} state={state} />
      </AgendaToolbar>
      <div className="mt-4">
        <AgendaLedger read={read} />
      </div>
    </TabPage>
  )
}

/**
 * B: on the first page with no filter (today's rule for the feature card) the newest agenda stands opened above
 * the list, and the list goes on from the one before it. With a filter or on a later page it is design A.
 */
function NewestOpened() {
  const state = useAgendaTabState()
  const read = useAgendaList(state)
  const newest = read.page === 1 && !read.hasFilters ? read.agendas[0] : undefined
  return (
    <TabPage section="agenda">
      <AgendaToolbar q={state.q} year={state.year}>
        <AgendaCount total={read.total} state={state} />
      </AgendaToolbar>
      {newest ? (
        <div className="mt-6 border-t border-border/70 pt-6">
          <NewestAgenda agenda={newest} />
          <h2 className={cn(HUB_CAPTION_CLASS, 'mb-2 mt-10')}>Ordinile de zi dinainte</h2>
        </div>
      ) : (
        <div className="mt-4" />
      )}
      <AgendaLedger read={read} skip={newest?.agendaKey} />
    </TabPage>
  )
}

const FIRST_PAGE: AgendaTabState = { page: 1, year: undefined, q: undefined, month: undefined }

/**
 * C: the calendar. What the address says, in this order:
 *   `q` or `pagina`  the list: the ledger of design A, with `an`. The search reads the whole archive, and a page
 *                    is a page of the list, so an old link (`?an=2019&pagina=2`) opens what it opened; `luna` waits
 *   `luna`           that month
 *   `an`             the newest month of that year (the year's first page says which)
 *   none             the newest agenda's month (the list's first page, the read the main page already makes)
 */
function MonthCalendar() {
  const state = useAgendaTabState()
  const isList = state.q !== undefined || state.page > 1
  // One read stands for both: the search's page, or (in a month) the first page, which names the newest month.
  const read = useAgendaList(isList ? state : FIRST_PAGE)
  const yearAnchor = useParliamentAgendas(1, !isList && state.month === undefined && state.year !== undefined ? { sittingYear: state.year } : undefined)
  const newestMonth = isList ? undefined : latestMonthOf(read.agendas)
  const month = state.month ?? latestMonthOf(yearAnchor.data?.agendas)
  const about = (
    <AgendaAbout>
      <p>Calendarul arată zilele planificate în ordinea de zi. O ordine de zi fără nicio zi datată nu apare în calendar; se găsește în căutare.</p>
    </AgendaAbout>
  )
  return (
    <TabPage section="agenda">
      <AgendaToolbar q={state.q} year={isList ? state.year : month?.year} allYears={isList} yearLeavesMonth={!isList}>
        <AgendaCount total={read.total} state={isList ? state : FIRST_PAGE} about={about} />
      </AgendaToolbar>
      <div className="mt-4">
        {isList ? (
          <>
            <AgendaLedger read={read} />
            <AgendaLink patch={{ q: undefined, pagina: undefined }} toTop className="mt-3 inline-flex min-h-11 items-center text-sm font-medium text-foreground underline-offset-4 hover:underline">
              Înapoi la calendar
              <span aria-hidden="true">&nbsp;→</span>
            </AgendaLink>
          </>
        ) : month ? (
          <MonthOfAgendas month={month} newestMonth={newestMonth} />
        ) : yearAnchor.isError ? (
          <MonthPanel month={undefined} newestMonth={newestMonth} read={{ status: 'failed', retry: () => void yearAnchor.refetch() }} />
        ) : yearAnchor.data ? (
          <MonthPanel
            month={undefined}
            newestMonth={newestMonth}
            read={{ status: 'ready', agendas: [], total: 0 }}
            emptyNote={state.year !== undefined ? `Nicio ordine de zi cu ședințe datate în ${String(state.year)}.` : 'Nicio ordine de zi cu ședințe datate.'}
          />
        ) : (
          <MonthPanel month={undefined} newestMonth={newestMonth} read={{ status: 'loading' }} />
        )}
      </div>
    </TabPage>
  )
}

export const prototype = {
  title: 'Parliament tab: Ordinea de zi',
  variants: {
    a: { title: 'Ledger', note: 'one line an agenda, figures in columns: for finding a sitting by its date', component: Ledger },
    b: { title: 'Newest agenda opened', note: 'the newest agenda with its first points and bill links, then the ledger: for what is on the plenary’s table', component: NewestOpened },
    c: { title: 'Month calendar', note: 'a month of sitting days and that month’s agendas, stepped month by month: for moving through time', component: MonthCalendar },
  },
  compare: ['a'],
} satisfies PrototypeDefinition
