import { plural, t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { Link } from '@tanstack/react-router'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { SignInToSeeMore } from '@/components/auth/sign-in-to-see-more'
import { cn } from '@/lib/utils'
import type { ParliamentAgenda } from '@/schemas/parliament'
import type { AgendaListRead } from '../hooks/use-agenda-list'
import { useParliamentLocale } from '../hooks/use-parliament-locale'
import { agendaDaysSpanMonths, agendaSpan, agendaTranscriptCount, formatAgendaDays, formatAgendaDayShortWithYear, isJointSittingTitle } from '../lib/agenda-format'
import { billsText, pointsText, sittingDaysText, transcriptsText, undatedSittingsText } from '../lib/agenda-list-words'
import { parliamentSiteKeys } from '../lib/parliament-list-address'
import { AgendaListLink } from './agenda-list-link'

/**
 * The archive as a ledger (design B's list, 9 Dec 2026): one line an agenda from `sm`, its days first (every title
 * opens with the same twelve words), then Puncte, Proiecte, Stenograme and Aprobată la in columns; on a phone the
 * figures are a line of words under the days. Latest first, as the API serves them.
 */

export const LEDGER_LIST_CLASS = 'divide-y divide-border/70 border-y border-border/70'
export const EMPTY_CLASS = 'border-y border-border/70 py-4 text-sm text-muted-foreground'
const CELL_CLASS = 'hidden shrink-0 text-right text-sm tabular-nums sm:block'
const COLUMN_WIDTHS = { items: 'w-16', bills: 'w-16', transcripts: 'w-24', approved: 'w-28' } as const

/** A joint sitting of the two chambers: the neutral hollow square of `ChamberMark` and its name (from the title). */
export function JointMark({ className }: { readonly className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 text-xs text-muted-foreground', className)} data-agenda-joint>
      <span aria-hidden="true" className="size-2.5 shrink-0 rounded-[2px] border-2 border-foreground/70" />
      {t`Ședință comună cu Senatul`}
    </span>
  )
}

// ── the row ──────────────────────────────────────────────────────────────────

/** The names of the row's columns, from `sm`: on a phone the row says its figures in words. */
function AgendaLedgerHead() {
  return (
    <div aria-hidden="true" className="hidden items-end gap-6 px-1 pb-2 text-xs text-muted-foreground sm:flex">
      <span className="min-w-0 flex-1">{t`Zilele de ședință`}</span>
      <span className={cn('text-right', COLUMN_WIDTHS.items)}>{t`Puncte`}</span>
      <span className={cn('text-right', COLUMN_WIDTHS.bills)}>{t({ message: 'Proiecte', context: 'parliament section: the bills' })}</span>
      <span className={cn('text-right', COLUMN_WIDTHS.transcripts)}>{t`Stenograme`}</span>
      <span className={cn('text-right', COLUMN_WIDTHS.approved)}>{t`Aprobată la`}</span>
    </div>
  )
}

/** One agenda. The whole row opens the agenda's page. */
function AgendaRow({ agenda }: { readonly agenda: ParliamentAgenda }) {
  const locale = useParliamentLocale()
  const span = agendaSpan(agenda.sittings)
  const transcripts = agendaTranscriptCount(agenda)
  const approved = agenda.approvedDate === undefined ? undefined : formatAgendaDayShortWithYear(agenda.approvedDate, locale)
  const words = [
    pointsText(agenda.itemCount),
    // The bills the agenda names, not only those with a page here.
    agenda.namedBillCount > 0 ? billsText(agenda.namedBillCount) : null,
    transcripts > 0 ? transcriptsText(transcripts) : null,
    approved === undefined ? t`fără dată de aprobare publicată` : t`aprobată la ${approved}`,
  ]
    .filter((word): word is string => word !== null)
    // Each fact wraps whole: a date is never cut over two lines.
    .map((word) => word.replace(/ /g, ' '))
  // What the days' label cannot say: the count of days when they run over two months, and the undated sittings.
  const dayNotes = [agendaDaysSpanMonths(agenda.sittings) ? sittingDaysText(span.datedDays) : null, span.undatedDays > 0 ? undatedSittingsText(span.undatedDays) : null].filter(
    (note): note is string => note !== null,
  )

  return (
    <li data-agenda-row>
      <Link
        to="/parlament/agenda/$agendaKey"
        params={{ agendaKey: agenda.agendaKey }}
        search={parliamentSiteKeys as never}
        className="group block px-1 py-2.5 transition-colors hover:bg-muted/40 sm:flex sm:items-baseline sm:gap-6 sm:py-3"
      >
        <span className="block min-w-0 sm:flex sm:flex-1 sm:flex-wrap sm:items-baseline sm:gap-x-3">
          <span className="block text-sm font-medium leading-snug text-foreground group-hover:underline group-hover:underline-offset-4">
            {formatAgendaDays(agenda.sittings, locale) ?? t`Ședință fără dată publicată`}
          </span>
          {isJointSittingTitle(agenda.title) ? <JointMark className="mt-1 flex sm:mt-0" /> : null}
          {dayNotes.length > 0 ? <span className="mt-0.5 block text-xs text-muted-foreground sm:mt-0">{dayNotes.join(' · ')}</span> : null}
        </span>
        <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground sm:hidden">{words.join(' · ')}</span>
        <span className={cn(CELL_CLASS, COLUMN_WIDTHS.items, 'text-foreground')}>
          <span aria-hidden="true">{agenda.itemCount}</span>
          <span className="sr-only">{pointsText(agenda.itemCount)}</span>
        </span>
        <span className={cn(CELL_CLASS, COLUMN_WIDTHS.bills, agenda.namedBillCount > 0 ? 'text-foreground' : 'text-muted-foreground')}>
          <span aria-hidden="true">{agenda.namedBillCount}</span>
          <span className="sr-only">{billsText(agenda.namedBillCount)}</span>
        </span>
        <span className={cn(CELL_CLASS, COLUMN_WIDTHS.transcripts, transcripts > 0 ? 'text-foreground' : 'text-muted-foreground')}>
          <span aria-hidden="true">{transcripts > 0 ? transcripts : '–'}</span>
          <span className="sr-only">{transcripts > 0 ? transcriptsText(transcripts) : t`nicio stenogramă`}</span>
        </span>
        <span className={cn(CELL_CLASS, COLUMN_WIDTHS.approved, 'text-xs text-muted-foreground')}>
          <span aria-hidden="true">{approved ?? t`nepublicată`}</span>
          <span className="sr-only">{approved === undefined ? t`fără dată de aprobare publicată` : t`aprobată la ${approved}`}</span>
        </span>
      </Link>
    </li>
  )
}

// ── states ───────────────────────────────────────────────────────────────────

/** Rows not read yet, in the height of the rows that replace them. */
export function AgendaRowsPending({ rows = 8, label }: { readonly rows?: number; readonly label: string }) {
  return (
    <div className={LEDGER_LIST_CLASS} aria-busy="true" aria-label={label}>
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="flex h-16 items-center px-1 sm:h-11">
          <span className="h-3 w-48 max-w-full animate-pulse rounded-sm bg-muted" />
        </div>
      ))}
    </div>
  )
}

/** A read that failed: says so and offers the retry. A failed read never prints "there are none". */
export function AgendaLoadError({ message, onRetry }: { readonly message: string; readonly onRetry: () => void }) {
  return (
    <div role="alert" className="space-y-3 border-y border-border/70 py-4 text-sm text-muted-foreground">
      <p>{message}</p>
      <button type="button" onClick={onRetry} className="inline-flex min-h-11 items-center rounded-sm border px-3 text-sm font-medium text-foreground transition-colors hover:bg-muted">
        {t`Încearcă din nou`}
      </button>
    </div>
  )
}

// ── pages ────────────────────────────────────────────────────────────────────

const PAGE_LINK_CLASS = 'inline-flex min-h-11 items-center gap-1 rounded-sm border px-3 text-sm font-medium text-foreground transition-colors hover:bg-muted'

/**
 * Which page this is, and links to the one before and the one after (a link adds a Back step, and a page can be
 * shared). For a reader who is not signed in the next page is the sign-in control (owner, 1 December 2026).
 */
function AgendaPager({ read }: { readonly read: AgendaListRead }) {
  if (read.lastPage <= 1) return null
  const page = read.page
  const lastPage = read.lastPage
  return (
    <nav aria-label={t`Paginile listei`} className="mt-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <p className="text-sm text-muted-foreground">
        <Trans>
          Pagina <span className="tabular-nums text-foreground">{page}</span> din <span className="tabular-nums">{lastPage}</span>
        </Trans>
      </p>
      <div className="flex flex-wrap items-center gap-2">
        {page > 1 ? (
          <AgendaListLink patch={{ pagina: page > 2 ? page - 1 : undefined }} toTop className={PAGE_LINK_CLASS}>
            <ChevronLeft aria-hidden="true" className="size-4" />
            {t`Pagina anterioară`}
          </AgendaListLink>
        ) : null}
        {read.gate === 'sign-in' || read.gate === 'renew' ? (
          <SignInToSeeMore state={read.gate} />
        ) : page < lastPage && read.gate === 'open' ? (
          <AgendaListLink patch={{ pagina: page + 1 }} toTop className={PAGE_LINK_CLASS}>
            {t`Pagina următoare`}
            <ChevronRight aria-hidden="true" className="size-4" />
          </AgendaListLink>
        ) : null}
      </div>
    </nav>
  )
}

/**
 * A page past the last (`?pagina=99`, or a list that shrank since the link was made): the agendas exist, this page
 * holds none. Said as such, with the way to the last page; never "none".
 */
function AgendaPastEnd({ read }: { readonly read: AgendaListRead }) {
  const page = read.page
  const lastPage = read.lastPage
  return (
    <div className={EMPTY_CLASS} data-agenda-past-end>
      {/* The words of the other lists' same state (members, bills). */}
      <p>
        {t`Pagina ${page} nu are ordini de zi.`}{' '}
        {plural(lastPage, { one: 'Lista are # pagină.', few: 'Lista are # pagini.', other: 'Lista are # de pagini.' })}
      </p>
      <AgendaListLink patch={{ pagina: lastPage > 1 ? lastPage : undefined }} toTop className={cn(PAGE_LINK_CLASS, 'mt-3')}>
        <ChevronLeft aria-hidden="true" className="size-4" />
        {lastPage > 1 ? t`Mergi la ultima pagină (${lastPage})` : t`Mergi la prima pagină`}
      </AgendaListLink>
    </div>
  )
}

// ── the list ─────────────────────────────────────────────────────────────────

/**
 * The agendas of one page with every state told apart: loading, failed (with a retry), refused (sign in), served but
 * empty (with and without filters), and the rows. `skip` leaves out the agenda opened above the list.
 */
export function AgendaLedger({ read, skip }: { readonly read: AgendaListRead; readonly skip?: string }) {
  if (read.isRefused) return <SignInToSeeMore state={read.gate === 'renew' ? 'renew' : 'sign-in'} />
  if (read.isFailed && read.agendas.length === 0) {
    return <AgendaLoadError message={t`Ordinile de zi nu s-au încărcat. O eroare de citire nu înseamnă că nu există.`} onRetry={read.retry} />
  }
  // Nothing served yet (loading, or a read not started: the server's render, a paused read): never "none".
  if (read.isLoading || read.total === undefined) return <AgendaRowsPending label={t`Se încarcă ordinile de zi`} />
  if (read.agendas.length === 0 && read.total > 0 && read.page > read.lastPage) return <AgendaPastEnd read={read} />
  // The count line above already says "none" and clears the filters: here, what to try next, or nothing more.
  if (read.agendas.length === 0) {
    if (read.hasQuery) return <p className={EMPTY_CLASS}>{t`Căutarea citește titlul ordinii de zi, adică data ședinței: de exemplu „decembrie 2019”. Un proiect se caută în lista „Proiecte”.`}</p>
    return read.hasFilters ? null : <p className={EMPTY_CLASS}>{t`Nicio ordine de zi în lista servită.`}</p>
  }
  const rows = skip === undefined ? read.agendas : read.agendas.filter((agenda) => agenda.agendaKey !== skip)
  return (
    <div>
      {rows.length > 0 ? (
        <>
          <AgendaLedgerHead />
          <ol className={LEDGER_LIST_CLASS}>
            {rows.map((agenda) => (
              <AgendaRow key={agenda.agendaKey} agenda={agenda} />
            ))}
          </ol>
        </>
      ) : null}
      <AgendaPager read={read} />
    </div>
  )
}
