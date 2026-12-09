import type { ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from 'lucide-react'
import { SignInToSeeMore } from '@/components/auth/sign-in-to-see-more'
import { SHOW_MORE_CLASS } from '@/features/procurement/components/home/home-chrome'
import { HUB_CAPTION_CLASS } from '@/features/statistics/components/hub/hub-chrome'
import { HubInfoNote } from '@/features/statistics/components/hub/hub-info-note'
import { cn } from '@/lib/utils'
import type { BillSortBy, ParliamentBillList, ParliamentBillSummary } from '@/schemas/parliament'
import { billDay, billsCountText, longDay, NO_FILTERS, PAGE_STEPS, shortDay, type BillsPatch, type BillsQuestion, type BillsRead } from './tab-proiecte.model'

/**
 * The bills list's rows and what stands around them, in the front-door look: the hubs' ruled rows (no card, no
 * border of their own), three text tiers (the title, the quiet line under it, the date).
 *
 * What a row prints is what the list read serves for certain:
 * - the title, as published;
 * - the number (`PL-x 785/2026`), which already carries the year the bill was registered;
 * - the stage in the source's own words (`la comisii`, `Lege 216/2026`, `respinsa`);
 * - the day of the last published step, or nothing when the source gave none.
 *
 * Left out, each on purpose (the RATIONALE lists them): the "Inițiat în …" badge (the list read cannot tell the
 * chamber a bill started in: a bill with a Chamber number is called the Chamber's even when it came from the
 * Senate), the type label (the title's first words say it, and on the newest bills it is read from those words),
 * the registration year (in the number), and the label "Următoarea etapă" (the value under it is the current stage).
 */

type Change = (patch: BillsPatch) => void

// The hubs' row classes (`main-page.head.tsx`, from `justice-rows.tsx`), copied so this file does not load the head.
const LIST_CLASS = 'divide-y divide-border/70 border-y border-border/70'
const ROW_CLASS = 'group grid items-start gap-x-6 px-1 py-3 transition-colors hover:bg-muted/40'
const TITLE_CLASS = 'text-sm font-medium leading-snug text-foreground group-hover:underline group-hover:underline-offset-4'
const META_CLASS = 'mt-1 text-xs leading-relaxed text-muted-foreground'
const DATE_CLASS = 'whitespace-nowrap text-right text-xs tabular-nums text-muted-foreground'
const UNDATED = 'fără dată publicată'

function BillLink({ bill, className, children }: { readonly bill: ParliamentBillSummary; readonly className?: string; readonly children: ReactNode }) {
  return (
    <Link to="/parlament/proiecte/$billId" params={{ billId: bill.billId }} className={className}>
      {children}
    </Link>
  )
}

/**
 * The number and the stage as published, on one quiet line. A long stage is cut with an ellipsis; the date that
 * joins the line on a phone (`day`) never is.
 */
function MetaLine({ bill, day, className }: { readonly bill: ParliamentBillSummary; readonly day: string | null; readonly className?: string }) {
  return (
    <span className={cn(META_CLASS, 'flex', className)}>
      <span className="min-w-0 truncate">
        <span className="tabular-nums">{bill.number}</span>
        <span aria-hidden="true"> · </span>
        <span className="sr-only">, stadiu: </span>
        {bill.currentStageLabel}
      </span>
      {day ? (
        <span className="shrink-0 whitespace-pre sm:hidden">
          <span aria-hidden="true"> · </span>
          <span className="sr-only">, ultima etapă: </span>
          {shortDay(day)}
        </span>
      ) : null}
    </span>
  )
}

// ───────────────────────────────────────────────────────── compact rows ──

/**
 * One bill in a few lines: the title (three lines at most, whole in the link's `title`), the number
 * and the stage, the date at the right from `sm` and on the quiet line on a phone, so the title keeps the row's width.
 */
function CompactRow({ bill, showDate = true }: { readonly bill: ParliamentBillSummary; readonly showDate?: boolean }) {
  const day = billDay(bill.lastUpdatedAt)
  return (
    <li>
      <BillLink bill={bill} className={cn(ROW_CLASS, 'grid-cols-1', showDate && 'sm:grid-cols-[minmax(0,1fr)_auto]')}>
        <span className="min-w-0">
          <span className={cn(TITLE_CLASS, 'line-clamp-3')} title={bill.title}>
            {bill.title}
          </span>
          <MetaLine bill={bill} day={showDate ? day : null} />
        </span>
        {showDate ? (
          <span className={cn(DATE_CLASS, 'hidden sm:block', !day && 'text-muted-foreground/70')}>
            <span className="sr-only">Ultima etapă: </span>
            {day ? shortDay(day) : UNDATED}
          </span>
        ) : null}
      </BillLink>
    </li>
  )
}

export function CompactRows({ bills, className }: { readonly bills: readonly ParliamentBillSummary[]; readonly className?: string }) {
  return (
    <ol className={cn(LIST_CLASS, className)}>
      {bills.map((bill) => (
        <CompactRow key={bill.billId} bill={bill} />
      ))}
    </ol>
  )
}

// ────────────────────────────────────────────────────────── rows by day ──

/**
 * One bill with what it does: the title, the bill's own statement of what it regulates where the source has one
 * (most recent bills do), then the number, the stage and what the last step was, in the source's words.
 */
function ReadingRow({ bill, showDate }: { readonly bill: ParliamentBillSummary; readonly showDate: boolean }) {
  const day = billDay(bill.lastUpdatedAt)
  return (
    <li>
      <BillLink bill={bill} className={cn(ROW_CLASS, 'grid-cols-1', showDate && 'sm:grid-cols-[minmax(0,1fr)_auto]')}>
        <span className="min-w-0">
          <span className={cn(TITLE_CLASS, 'line-clamp-3')} title={bill.title}>
            {bill.title}
          </span>
          {bill.objectOfRegulation ? <span className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-muted-foreground">{bill.objectOfRegulation}</span> : null}
          <MetaLine bill={bill} day={showDate ? day : null} className="mt-1.5" />
          {bill.lastEventDescription ? (
            <span className="block truncate text-xs leading-relaxed text-muted-foreground" title={bill.lastEventDescription}>
              Ultima etapă: {bill.lastEventDescription}
            </span>
          ) : null}
        </span>
        {showDate ? (
          <span className={cn(DATE_CLASS, 'hidden sm:block', !day && 'text-muted-foreground/70')}>
            <span className="sr-only">Ultima etapă: </span>
            {day ? shortDay(day) : UNDATED}
          </span>
        ) : null}
      </BillLink>
    </li>
  )
}

type DayGroup = { readonly day: string | null; readonly bills: ParliamentBillSummary[] }

/** The page's rows under the day of their last step, in the order the API gave them. Undated bills get a named group. */
function groupByDay(bills: readonly ParliamentBillSummary[]): readonly DayGroup[] {
  const groups: DayGroup[] = []
  for (const bill of bills) {
    const day = billDay(bill.lastUpdatedAt)
    const last = groups[groups.length - 1] as DayGroup | undefined
    if (last && last.day === day) last.bills.push(bill)
    else groups.push({ day, bills: [bill] })
  }
  return groups
}

/**
 * The list as a journal: under a date order the day is said once, as the group's heading (beside the group from
 * `lg`, above it on a phone), and its rows carry no date. Under a title order there are no days to group by, and
 * each row carries its own date.
 */
export function RowsByDay({ bills, sort, className }: { readonly bills: readonly ParliamentBillSummary[]; readonly sort: BillSortBy; readonly className?: string }) {
  if (sort === 'title_asc' || sort === 'title_desc') {
    return (
      <ol className={cn(LIST_CLASS, className)}>
        {bills.map((bill) => (
          <ReadingRow key={bill.billId} bill={bill} showDate />
        ))}
      </ol>
    )
  }
  return (
    <div className={cn('space-y-8', className)}>
      {groupByDay(bills).map((group) => (
        <section key={group.day ?? 'undated'} className="grid grid-cols-1 gap-x-8 gap-y-2 lg:grid-cols-[10rem_minmax(0,1fr)]">
          <h2 className={cn(HUB_CAPTION_CLASS, 'lg:pt-3')}>{group.day ? longDay(group.day) : 'Fără dată publicată'}</h2>
          <ol className={LIST_CLASS}>
            {group.bills.map((bill) => (
              <ReadingRow key={bill.billId} bill={bill} showDate={false} />
            ))}
          </ol>
        </section>
      ))}
    </div>
  )
}

// ──────────────────────────────────────────────────────────────── table ──

function SortHead({ label, sort, ascending, descending, onChange, align = 'left', className }: { readonly label: string; readonly sort: BillSortBy; readonly ascending: BillSortBy; readonly descending: BillSortBy; readonly onChange: Change; readonly align?: 'left' | 'right'; readonly className?: string }) {
  const state = sort === ascending ? 'ascending' : sort === descending ? 'descending' : 'none'
  const Icon = state === 'ascending' ? ArrowUp : state === 'descending' ? ArrowDown : ArrowUpDown
  // A date column opens latest first, a title column A to Z; a second click turns the order round.
  const first = ascending.startsWith('updated') ? descending : ascending
  const next = state === 'none' ? first : state === 'ascending' ? descending : ascending
  return (
    <th scope="col" aria-sort={state} className={cn('py-0 font-medium', align === 'right' ? 'pl-4 text-right' : 'pr-4 text-left', className)}>
      <button type="button" onClick={() => onChange({ sort: next })} className={cn('inline-flex min-h-10 items-center gap-1.5 hover:text-foreground', state !== 'none' && 'text-foreground')}>
        {label}
        <Icon aria-hidden="true" className="size-3.5" />
      </button>
    </th>
  )
}

/**
 * The list as a table, from `md`: number, title, stage, last step, each a column to read straight down; the two
 * columns the API can order by carry the order in their heads. On a phone the same rows are the compact rows.
 */
export function BillsTable({ bills, sort, onChange, className }: { readonly bills: readonly ParliamentBillSummary[]; readonly sort: BillSortBy; readonly onChange: Change; readonly className?: string }) {
  return (
    <div className={className}>
      <CompactRows bills={bills} className="md:hidden" />
      <table className="hidden w-full table-fixed border-collapse text-sm md:table">
        <thead>
          <tr className="border-b border-border/70 text-xs text-muted-foreground">
            <th scope="col" className="w-36 py-0 pl-1 pr-4 text-left font-medium">
              Număr
            </th>
            <SortHead label="Titlu" sort={sort} ascending="title_asc" descending="title_desc" onChange={onChange} />
            <th scope="col" className="w-48 py-0 pr-4 text-left font-medium">
              Stadiu
            </th>
            <SortHead label="Ultima etapă" sort={sort} ascending="updated_asc" descending="updated_desc" onChange={onChange} align="right" className="w-36" />
          </tr>
        </thead>
        <tbody className="divide-y divide-border/70 border-b border-border/70">
          {bills.map((bill) => {
            const day = billDay(bill.lastUpdatedAt)
            return (
              <tr key={bill.billId} className="align-top transition-colors hover:bg-muted/40">
                <td className="whitespace-nowrap py-3 pl-1 pr-4 text-xs tabular-nums leading-5 text-muted-foreground">{bill.number}</td>
                <td className="py-3 pr-4">
                  <BillLink bill={bill} className="line-clamp-2 font-medium leading-snug text-foreground underline-offset-4 hover:underline">
                    <span title={bill.title}>{bill.title}</span>
                  </BillLink>
                </td>
                <td className="break-words py-3 pr-4 text-xs leading-5 text-muted-foreground">{bill.currentStageLabel}</td>
                <td className={cn(DATE_CLASS, 'py-3 pl-4 pr-1 leading-5', !day && 'text-muted-foreground/70')}>{day ? shortDay(day) : UNDATED}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

// ───────────────────────────────────────────────────────── around rows ──

/**
 * The line above the rows: the selection's count at the left (its place held while the first answer is read; an
 * empty answer is said by the list's body, not as "0") and,
 * from `sm`, the name of the column at the right, said once: the date on each row is the day of the last step.
 */
export function ListHead({ read, question, dateColumn = true, className }: { readonly read: BillsRead; readonly question: BillsQuestion; readonly dateColumn?: boolean; readonly className?: string }) {
  const { data } = read
  return (
    <div className={cn('flex items-end justify-between gap-6 px-1 pb-2 text-sm text-muted-foreground', className)}>
      <p aria-live="polite">
        {data && data.total > 0 ? (
          <>
            <span className="font-semibold tabular-nums text-foreground">{billsCountText(data.total, data.totalEstimated)}</span>
            {data.page > 1 ? ` · pagina ${String(data.page)}` : null}
            {question.page > 1 && data.page === 1 ? ' · prima pagină' : null}
          </>
        ) : read.pending ? (
          <span aria-hidden="true" className="inline-block h-[0.8em] w-40 animate-pulse rounded-sm bg-muted align-middle" />
        ) : (
          '\u00a0'
        )}
      </p>
      {dateColumn ? (
        <span aria-hidden="true" className="hidden shrink-0 text-xs sm:block">
          Ultima etapă
        </span>
      ) : null}
    </div>
  )
}

/** Rows not read yet, in the height of the rows that replace them. */
function RowsPending({ rows = 8, tall = false }: { readonly rows?: number; readonly tall?: boolean }) {
  return (
    <div className={LIST_CLASS} aria-busy="true" aria-label="Se încarcă proiectele de lege">
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className={cn('space-y-2 px-1 py-3', tall && 'pb-6')} aria-hidden="true">
          <div className="h-4 w-full animate-pulse rounded-sm bg-muted/60" />
          <div className="h-4 w-2/3 animate-pulse rounded-sm bg-muted/60" />
          <div className="h-3 w-40 animate-pulse rounded-sm bg-muted/60" />
        </div>
      ))}
    </div>
  )
}

/**
 * The list's body in each of its states, told apart in words: being read, refused (a later page, for a reader not
 * signed in), failed (with the retry; never "there are none"), empty (with the way out), or `children` (the rows).
 * While a new answer is read the last one stays, dimmed, so the page keeps its height.
 */
export function ListBody({ read, question, onChange, tall, children }: { readonly read: BillsRead; readonly question: BillsQuestion; readonly onChange: Change; readonly tall?: boolean; readonly children: (data: ParliamentBillList) => ReactNode }) {
  if (read.pending) return <RowsPending tall={tall} />
  if (read.refused) {
    return (
      <div className="space-y-3 border-y border-border/70 py-6 text-sm text-muted-foreground">
        <p>Pagina {question.page} se deschide după autentificare. Prima pagină este deschisă oricui.</p>
        <SignInToSeeMore state={read.gate === 'renew' ? 'renew' : 'sign-in'} />
      </div>
    )
  }
  if (read.failed || !read.data) {
    return (
      <div role="alert" className="space-y-3 border-y border-border/70 py-6 text-sm text-muted-foreground">
        <p className="font-medium text-foreground">Lista proiectelor de lege nu a putut fi încărcată</p>
        <p>Serviciul de date nu a răspuns. Niciun rezultat nu este ascuns ca și cum lista ar fi goală.</p>
        <button type="button" onClick={read.retry} className="inline-flex min-h-11 items-center rounded-sm border px-3 text-sm font-medium text-foreground transition-colors hover:bg-muted sm:min-h-9">
          Încearcă din nou
        </button>
      </div>
    )
  }
  if (read.data.total === 0 || read.data.bills.length === 0) {
    const filtered = Boolean(question.q || question.stage || question.initiator || question.from || question.to)
    return (
      <div className="space-y-3 border-y border-border/70 py-6 text-sm text-muted-foreground">
        <p className="font-medium text-foreground">Niciun proiect de lege nu corespunde.</p>
        {filtered ? (
          <>
            <p>Căutarea se face în titlu și în număr (de ex. 785/2026), cu sau fără diacritice. Filtrele se aplică împreună.</p>
            <button type="button" onClick={() => onChange(NO_FILTERS)} className="inline-flex min-h-11 items-center rounded-sm border px-3 text-sm font-medium text-foreground transition-colors hover:bg-muted sm:min-h-9">
              Șterge căutarea și filtrele
            </button>
          </>
        ) : null}
      </div>
    )
  }
  return (
    <div className={cn('transition-opacity', read.stale && 'opacity-50')} aria-busy={read.stale || undefined}>
      {children(read.data)}
    </div>
  )
}

const PAGE_BUTTON = 'flex size-11 items-center justify-center border bg-background text-foreground transition-colors hover:bg-muted disabled:opacity-40 disabled:hover:bg-background sm:size-9'

/**
 * Under the rows. The first page grows where it stands ("Arată încă 25") up to the hundred rows an anonymous reader
 * may read; past that the list goes on in pages of a hundred, which need a signed-in reader: for anyone else the
 * shared sign-in control stands where the pager would, with the rows already read still on screen.
 */
export function ListFoot({ read, question, onChange, className }: { readonly read: BillsRead; readonly question: BillsQuestion; readonly onChange: Change; readonly className?: string }) {
  const { data, gate } = read
  if (!data || data.bills.length === 0) return null
  const firstRow = (data.page - 1) * data.pageSize + 1
  const lastRow = firstRow + data.bills.length - 1
  const nextStep = PAGE_STEPS.find((step) => step > data.pageSize)
  const growing = data.page === 1 && question.page === 1 && nextStep !== undefined && data.total > data.bills.length
  const hasPages = data.totalPages > 1
  const held = gate === 'pending'
  const toPage = (page: number) => onChange({ page, pageSize: data.pageSize })
  return (
    <div className={cn('flex flex-wrap items-center justify-between gap-x-6 gap-y-2', className)}>
      <p className="text-sm tabular-nums text-muted-foreground">
        {firstRow === 1 ? data.bills.length : `${firstRow.toLocaleString('ro-RO')}–${lastRow.toLocaleString('ro-RO')}`} din {billsCountText(data.total, data.totalEstimated)}
      </p>
      {growing ? (
        <button type="button" onClick={() => onChange({ page: 1, pageSize: nextStep })} className={cn(SHOW_MORE_CLASS, 'mt-0')}>
          Arată încă {nextStep - data.pageSize}
          <span aria-hidden="true">&nbsp;↓</span>
        </button>
      ) : !hasPages ? null : gate === 'sign-in' || gate === 'renew' ? (
        <SignInToSeeMore state={gate} />
      ) : (
        <nav aria-label="Paginile listei de proiecte" className="flex items-center gap-1">
          <button type="button" aria-label="Prima pagină" disabled={data.page <= 1} onClick={() => toPage(1)} className={PAGE_BUTTON}>
            <ChevronsLeft aria-hidden="true" className="size-4" />
          </button>
          <button type="button" aria-label="Pagina anterioară" disabled={data.page <= 1} onClick={() => toPage(data.page - 1)} className={PAGE_BUTTON}>
            <ChevronLeft aria-hidden="true" className="size-4" />
          </button>
          <span className="px-2 text-sm tabular-nums text-muted-foreground">
            pagina {data.page}
            {data.totalEstimated ? null : ` din ${data.totalPages.toLocaleString('ro-RO')}`}
          </span>
          <button type="button" aria-label="Pagina următoare" disabled={held || data.page >= data.totalPages} onClick={() => toPage(data.page + 1)} className={PAGE_BUTTON}>
            <ChevronRight aria-hidden="true" className="size-4" />
          </button>
          {data.totalEstimated ? null : (
            <button type="button" aria-label="Ultima pagină" disabled={held || data.page >= data.totalPages} onClick={() => toPage(data.totalPages)} className={PAGE_BUTTON}>
              <ChevronsRight aria-hidden="true" className="size-4" />
            </button>
          )}
        </nav>
      )}
    </div>
  )
}

// A whole tap target on a phone, a plain text link from `sm` (the hubs' shortcut links).
const SOURCE_LINK = 'inline-flex min-h-11 items-center font-medium text-foreground underline-offset-4 hover:underline sm:min-h-0'

/** The source, said once for the page, with the caveats behind one marker. */
export function SourceLine({ className }: { readonly className?: string }) {
  return (
    <div className={cn('flex flex-wrap items-center gap-x-1.5 text-sm text-muted-foreground', className)}>
      <span>Sursa:</span>
      <a href="https://www.cdep.ro/pls/legis/legis_pck.home" target="_blank" rel="noopener noreferrer" className={SOURCE_LINK}>
        Camera Deputaților
        <span aria-hidden="true">&nbsp;↗</span>
        <span className="sr-only"> (se deschide într-o filă nouă)</span>
      </a>
      <span>și</span>
      <a href="https://www.senat.ro/Legis/lista.aspx" target="_blank" rel="noopener noreferrer" className={SOURCE_LINK}>
        Senatul României
        <span aria-hidden="true">&nbsp;↗</span>
        <span className="sr-only"> (se deschide într-o filă nouă)</span>
      </a>
      <HubInfoNote label="Despre aceste date">
        <p>Stadiul de pe fiecare rând este scris cum îl publică sursa. Filtrul „Stadiu” grupează proiectele în cinci stări: în lucru, legi, respinse, retrase, clasate.</p>
        <p>Data este ziua ultimei etape publicate. Un proiect pentru care sursa nu a publicat nicio dată apare fără dată.</p>
        <p>Un total peste 10.000 este o estimare.</p>
        <p>Căutarea se face în titlu și în număr (de ex. 785/2026), cu sau fără diacritice.</p>
      </HubInfoNote>
    </div>
  )
}
