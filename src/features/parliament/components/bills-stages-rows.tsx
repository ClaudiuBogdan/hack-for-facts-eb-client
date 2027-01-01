import type { ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { useLingui } from '@lingui/react/macro'
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from 'lucide-react'
import { SignInToSeeMore } from '@/components/auth/sign-in-to-see-more'
import type { PagingGateState } from '@/components/auth/use-paging-gate'
import { SHOW_MORE_CLASS } from '@/features/procurement/components/home/home-chrome'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { HubInfoNote } from '@/features/statistics/components/hub/hub-info-note'
import { cn } from '@/lib/utils'
import type { BillSortBy } from '@/schemas/parliament'
import type { ParliamentBillsListPage, ParliamentBillsListRow } from '../api/parliament-bills-list-api'
import { initiativeMethodText, INITIATIVE_KIND_LABEL, STATUS_WORD } from '../lib/bills-list-labels'
import { hasAnyFilter, NO_FILTERS, nextPageStep, type BillsPatch, type BillsQuestion } from '../lib/bills-list-question'
import { getRecordTitle } from '../lib/formatting'
import { parliamentSiteKeys } from '../lib/parliament-list-address'
import { useBillsCountFormat } from './bills-stages-format'
import { BillStatusMark } from './bills-stages-tiles'

/**
 * The bills list's rows and what stands around them, in the hubs' look (ruled rows, three text tiers). A row prints
 * what the list read serves: the title as published, the bill's own summary (2 lines), the number, the stage
 * (`status`, a neutral mark and a plain word; the source's words beside it on a wide screen), the initiator as our
 * classification, and the last step: its day ("fără dată publicată" when the source gave none) and what it was.
 */

type Change = (patch: BillsPatch) => void

const LIST_CLASS = 'divide-y divide-border/70 border-y border-border/70'
const ROW_CLASS = 'group block px-1 py-3 transition-colors hover:bg-muted/40'
const TITLE_CLASS = 'text-sm font-medium leading-snug text-foreground group-hover:underline group-hover:underline-offset-4'
const SUMMARY_CLASS = 'mt-1 line-clamp-2 text-sm leading-relaxed text-muted-foreground'
const META_CLASS = 'text-xs leading-relaxed text-muted-foreground'

function rowLink(bill: ParliamentBillsListRow) {
  return { to: '/parlament/proiecte/$billId', params: { billId: bill.billId }, search: parliamentSiteKeys as never } as const
}

/** The initiator as our classification, with the rule behind it as the hover title; nothing when unclassified. */
function useInitiator(bill: ParliamentBillsListRow): { readonly label: string; readonly method: string | undefined } | null {
  const { i18n } = useLingui()
  if (bill.initiativeKind === 'unknown') return null
  const method = initiativeMethodText(bill.initiativeKindMethod)
  return { label: i18n._(INITIATIVE_KIND_LABEL[bill.initiativeKind]), method: typeof method === 'string' ? method : method ? i18n._(method) : undefined }
}

/** The source's own words for the stage, when they say more than the stage's word. */
function sourceWords(bill: ParliamentBillsListRow, word: string): string | undefined {
  const words = bill.sourceStatusText
  return words && words.toLowerCase() !== word.toLowerCase() ? words : undefined
}

// ───────────────────────────────────────────────────────── phone rows ──

/**
 * One bill on a phone: the title (3 lines), the summary (2), the number · stage · initiator, the last step. The title is
 * the link and stretches over the row (one target), so the initiator's rule can be a button of its own above it.
 */
function CompactRow({ bill }: { readonly bill: ParliamentBillsListRow }) {
  const { i18n } = useLingui()
  const { shortDay } = useBillsCountFormat()
  const initiator = useInitiator(bill)
  const day = bill.lastUpdatedAt ? shortDay(bill.lastUpdatedAt) : undefined
  return (
    <li className={cn(ROW_CLASS, 'relative')}>
      <Link {...rowLink(bill)} className={cn(TITLE_CLASS, 'line-clamp-3 after:absolute after:inset-0')}>
        {getRecordTitle(bill)}
      </Link>
      {bill.objectOfRegulation ? <span className={cn(SUMMARY_CLASS, 'block')}>{bill.objectOfRegulation}</span> : null}
      <span className={cn(META_CLASS, 'mt-1.5 flex flex-wrap items-center gap-x-1.5')}>
        <span className="tabular-nums">{bill.number}</span>
        <span aria-hidden="true">·</span>
        <span className="inline-flex items-center gap-1 text-foreground/80">
          <BillStatusMark status={bill.status} className="size-3" />
          <span className="sr-only">{t`stadiu:`} </span>
          {i18n._(STATUS_WORD[bill.status])}
        </span>
        {initiator ? (
          <>
            <span aria-hidden="true">·</span>
            {initiator.method ? (
              <span className="relative">
                <InitiatorRule label={initiator.label} method={initiator.method} />
              </span>
            ) : (
              <span>
                <span className="sr-only">{t`inițiator, clasificarea noastră:`} </span>
                {initiator.label}
              </span>
            )}
          </>
        ) : null}
      </span>
      {day || bill.lastEventDescription ? (
        <span className={cn(META_CLASS, 'block truncate')}>
          <span className="sr-only">{t`Ultima etapă:`} </span>
          {day ? <span className="tabular-nums">{day}</span> : null}
          {day && bill.lastEventDescription ? <span aria-hidden="true"> · </span> : null}
          {bill.lastEventDescription}
        </span>
      ) : null}
    </li>
  )
}

// ──────────────────────────────────────────────────────────────── table ──

function SortHead({ label, sort, ascending, descending, onChange, className }: { readonly label: string; readonly sort: BillSortBy; readonly ascending: BillSortBy; readonly descending: BillSortBy; readonly onChange: Change; readonly className?: string }) {
  const state = sort === ascending ? 'ascending' : sort === descending ? 'descending' : 'none'
  const Icon = state === 'ascending' ? ArrowUp : state === 'descending' ? ArrowDown : ArrowUpDown
  // A date column opens latest first, a title column A to Z; a second click turns the order round.
  const first = ascending.startsWith('updated') ? descending : ascending
  const next = state === 'none' ? first : state === 'ascending' ? descending : ascending
  return (
    <th scope="col" aria-sort={state} className={cn('py-0 pr-4 text-left font-medium', className)}>
      <button type="button" onClick={() => onChange({ sort: next })} className={cn('inline-flex min-h-10 items-center gap-1.5 hover:text-foreground', state !== 'none' && 'text-foreground')}>
        {label}
        <Icon aria-hidden="true" className="size-3.5" />
      </button>
    </th>
  )
}

function TableRow({ bill }: { readonly bill: ParliamentBillsListRow }) {
  const { i18n } = useLingui()
  const { shortDay } = useBillsCountFormat()
  const initiator = useInitiator(bill)
  const word = i18n._(STATUS_WORD[bill.status])
  const words = sourceWords(bill, word)
  return (
    <tr className="align-top transition-colors hover:bg-muted/40">
      <td className="whitespace-nowrap py-3 pl-1 pr-4 text-xs tabular-nums leading-5 text-muted-foreground">{bill.number}</td>
      <td className="py-3 pr-4">
        <Link {...rowLink(bill)} title={getRecordTitle(bill)} className="line-clamp-2 font-medium leading-snug text-foreground underline-offset-4 hover:underline">
          {getRecordTitle(bill)}
        </Link>
        {bill.objectOfRegulation ? <p className={SUMMARY_CLASS}>{bill.objectOfRegulation}</p> : null}
      </td>
      <td className="py-3 pr-4 leading-5">
        <span className="inline-flex items-center gap-1.5 text-sm text-foreground/80">
          <BillStatusMark status={bill.status} />
          {word}
        </span>
        {words ? <span className="mt-0.5 block break-words text-xs text-muted-foreground">{words}</span> : null}
      </td>
      <td className="py-3 pr-4 text-xs leading-5 text-muted-foreground">
        {initiator ? (
          initiator.method ? (
            <InitiatorRule label={initiator.label} method={initiator.method} />
          ) : (
            <span>{initiator.label}</span>
          )
        ) : (
          <>
            <span aria-hidden="true">—</span>
            <span className="sr-only">{t`neclasificat`}</span>
          </>
        )}
      </td>
      <td className="py-3 pr-1 text-xs leading-5 text-muted-foreground">
        {bill.lastUpdatedAt ? <span className="tabular-nums text-foreground/80">{shortDay(bill.lastUpdatedAt)}</span> : <span className="text-muted-foreground/80">{t`fără dată publicată`}</span>}
        {bill.lastEventDescription ? (
          <span className="mt-0.5 line-clamp-2" title={bill.lastEventDescription}>
            {bill.lastEventDescription}
          </span>
        ) : null}
      </td>
    </tr>
  )
}

/**
 * A row's initiator with the rule behind it, a tap, a click or a key away (it was a hover title, out of reach on a
 * touch screen and from the keyboard).
 */
function InitiatorRule({ label, method }: { readonly label: string; readonly method: string }) {
  return (
    <Popover>
      <PopoverTrigger className="-my-3 inline-flex min-h-11 items-center text-left underline decoration-dotted underline-offset-4 hover:text-foreground pointer-fine:my-0 pointer-fine:min-h-0">
        {label}
        <span className="sr-only">{t`, cum am stabilit inițiatorul`}</span>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[min(92vw,20rem)] text-sm leading-relaxed text-muted-foreground">
        {t`Clasificarea noastră, ${method}.`}
      </PopoverContent>
    </Popover>
  )
}

/** The initiator column's note: it is our classification, and how it is made. */
export function BillsInitiatorNote() {
  return (
    <HubInfoNote label={t`Despre inițiator`}>
      <p>{t`Inițiatorul este clasificarea noastră, nu un câmp publicat de Parlament.`}</p>
      <p>{t`Îl stabilim după felul inițiativei publicat de Camera Deputaților (proiect de lege: Guvern; propunere legislativă: parlamentari) sau după lista inițiatorilor. Regula fiecărui proiect se deschide din inițiatorul lui.`}</p>
      <p>{t`Un proiect fără un semn clasificabil în sursă nu are inițiator în listă.`}</p>
    </HubInfoNote>
  )
}

/**
 * The rows: a table from `lg` (number, title with its summary, stage, initiator, last step; the order in the heads of
 * the two columns the API can order by), the compact rows below it.
 */
export function BillsRows({ bills, sort, onChange, className }: { readonly bills: readonly ParliamentBillsListRow[]; readonly sort: BillSortBy; readonly onChange: Change; readonly className?: string }) {
  return (
    <div className={className}>
      <ol className={cn(LIST_CLASS, 'lg:hidden')}>
        {bills.map((bill) => (
          <CompactRow key={bill.billId} bill={bill} />
        ))}
      </ol>
      <table className="hidden w-full table-fixed border-collapse text-sm lg:table">
        <thead>
          <tr className="border-b border-border/70 text-xs text-muted-foreground">
            <th scope="col" className="w-32 py-0 pl-1 pr-4 text-left font-medium">
              {t`Număr`}
            </th>
            <SortHead label={t`Titlu`} sort={sort} ascending="title_asc" descending="title_desc" onChange={onChange} />
            <th scope="col" className="w-40 py-0 pr-4 text-left font-medium">
              {t`Stadiu`}
            </th>
            <th scope="col" className="w-32 py-0 pr-4 text-left font-medium">
              <span className="inline-flex items-center gap-1">
                {t`Inițiator`}
                <BillsInitiatorNote />
              </span>
            </th>
            <SortHead label={t`Ultima etapă`} sort={sort} ascending="updated_asc" descending="updated_desc" onChange={onChange} className="w-56 pr-1" />
          </tr>
        </thead>
        <tbody className="divide-y divide-border/70 border-b border-border/70">
          {bills.map((bill) => (
            <TableRow key={bill.billId} bill={bill} />
          ))}
        </tbody>
      </table>
    </div>
  )
}

// ───────────────────────────────────────────────────────── around rows ──

/** Rows not read yet, in the height of the rows that replace them. */
function RowsPending({ rows = 8 }: { readonly rows?: number }) {
  return (
    <div className={LIST_CLASS} aria-busy="true" aria-label={t`Se încarcă proiectele de lege`}>
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="space-y-2 px-1 py-3" aria-hidden="true">
          <div className="h-4 w-full animate-pulse rounded-sm bg-muted/60" />
          <div className="h-4 w-2/3 animate-pulse rounded-sm bg-muted/60" />
          <div className="h-3 w-40 animate-pulse rounded-sm bg-muted/60" />
        </div>
      ))}
    </div>
  )
}

export type BillsListRead = {
  /** The rows on screen: the answer, or the last answer while the next one is read (then `stale`). */
  readonly data: ParliamentBillsListPage | undefined
  readonly stale: boolean
  readonly pending: boolean
  readonly failed: boolean
  /** A later page the API refused, with no rows to show: signing in brings it, a retry does not. */
  readonly refused: boolean
  /** The address asks a later page, and the first one is shown: the reader is not signed in. */
  readonly held: boolean
  readonly gate: PagingGateState
  readonly retry: () => void
}

const STATE_CLASS = 'space-y-3 border-y border-border/70 py-6 text-sm text-muted-foreground'
const STATE_BUTTON = 'inline-flex min-h-11 items-center rounded-sm border px-3 text-sm font-medium text-foreground transition-colors hover:bg-muted sm:min-h-9'

/**
 * The list's body in each of its states, told apart in words: being read, refused (a later page, for a reader not
 * signed in), failed (with the retry; never "there are none"), empty (with the way out), or `children` (the rows).
 * While a new answer is read the last one stays, dimmed, so the page keeps its height.
 */
export function BillsListBody({ read, question, onChange, children }: { readonly read: BillsListRead; readonly question: BillsQuestion; readonly onChange: Change; readonly children: (data: ParliamentBillsListPage) => ReactNode }) {
  if (read.pending) return <RowsPending />
  if (read.refused) {
    return (
      <div className={STATE_CLASS}>
        <p>{t`Pagina ${question.page} se deschide după autentificare. Prima pagină este deschisă oricui.`}</p>
        <SignInToSeeMore state={read.gate === 'renew' ? 'renew' : 'sign-in'} />
      </div>
    )
  }
  if (read.failed || !read.data) {
    return (
      <div role="alert" className={STATE_CLASS}>
        <p className="font-medium text-foreground">{t`Lista proiectelor de lege nu a putut fi încărcată`}</p>
        <p>{t`Serviciul de date nu a răspuns. Niciun rezultat nu este ascuns ca și cum lista ar fi goală.`}</p>
        <button type="button" onClick={read.retry} className={STATE_BUTTON}>
          {t`Încearcă din nou`}
        </button>
      </div>
    )
  }
  if (read.data.bills.length === 0 && read.data.total > 0 && question.page > 1) {
    const data = read.data
    const lastPage = data.totalPages
    return (
      <div className={STATE_CLASS} data-bills-past-end>
        <p className="font-medium text-foreground">{t`Pagina ${question.page} nu are proiecte: lista se termină înainte.`}</p>
        <div className="flex flex-wrap gap-2">
          {data.totalEstimated || lastPage <= 1 ? null : (
            <button type="button" onClick={() => onChange({ page: lastPage, pageSize: data.pageSize })} className={STATE_BUTTON}>
              {t`Mergi la ultima pagină (${lastPage})`}
            </button>
          )}
          <button type="button" onClick={() => onChange({ page: 1, pageSize: undefined })} className={STATE_BUTTON}>
            {t`Mergi la prima pagină`}
          </button>
        </div>
      </div>
    )
  }
  if (read.data.total === 0 || read.data.bills.length === 0) {
    return (
      <div className={STATE_CLASS}>
        <p className="font-medium text-foreground">{t`Niciun proiect de lege nu corespunde.`}</p>
        {hasAnyFilter(question) ? (
          <>
            <p>{t`Căutarea se face în titlu și în număr (de ex. PL 785/2026), cu sau fără diacritice. Filtrele se aplică împreună.`}</p>
            <button type="button" onClick={() => onChange(NO_FILTERS)} className={STATE_BUTTON}>
              {t`Șterge căutarea și filtrele`}
            </button>
          </>
        ) : null}
      </div>
    )
  }
  return (
    <>
      {read.held ? (
        <p className="mb-3 text-sm text-muted-foreground" data-bills-held>
          {t`Pagina ${question.page} se deschide după autentificare. Prima pagină este deschisă oricui.`}
        </p>
      ) : null}
      <div className={cn('transition-opacity', read.stale && 'opacity-50')} aria-busy={read.stale || undefined}>
        {children(read.data)}
      </div>
    </>
  )
}

const PAGE_BUTTON = 'flex size-11 items-center justify-center border bg-background text-foreground transition-colors hover:bg-muted disabled:opacity-40 disabled:hover:bg-background aria-disabled:opacity-40 aria-disabled:hover:bg-background sm:size-9'

/**
 * Under the rows. The first page grows where it stands ("Arată încă 25") to the hundred rows a reader not signed in may
 * read; past that the list goes on in pages, which need a signed-in reader: for anyone else the shared sign-in control
 * stands where the pager would, with the rows already read still on screen. `exactTotal` is the stage count for the
 * selection when it is known: it replaces the list's capped total.
 */
export function BillsListFoot({
  read,
  question,
  exactTotal,
  onChange,
  onPageMoved,
  className,
}: {
  readonly read: BillsListRead
  readonly question: BillsQuestion
  readonly exactTotal: number | undefined
  readonly onChange: Change
  /** After a move to another page: the reader is at the foot, the new page's rows start above. */
  readonly onPageMoved?: () => void
  readonly className?: string
}) {
  const { formatCount, billsCountText } = useBillsCountFormat()
  const { data, gate, stale } = read
  if (!data || data.bills.length === 0) return null
  const firstRow = (data.page - 1) * data.pageSize + 1
  const lastRow = firstRow + data.bills.length - 1
  const total = stale ? data.total : exactTotal ?? data.total
  const estimated = (stale || exactTotal === undefined) && data.totalEstimated
  const nextStep = nextPageStep(data.pageSize)
  const growing = data.page === 1 && question.page === 1 && nextStep !== undefined && total > data.bills.length
  const held = gate === 'pending'
  // While the next answer is read the controls stay in place and inert: `aria-disabled`, since `disabled` drops the
  // focused button's focus to the page.
  const inert = stale || undefined
  const toPage = (page: number) => {
    if (stale) return
    onChange({ page, pageSize: data.pageSize })
    onPageMoved?.()
  }
  const shown = firstRow === 1 ? formatCount(data.bills.length) : `${formatCount(firstRow)}–${formatCount(lastRow)}`
  return (
    <div className={cn('flex flex-wrap items-center justify-between gap-x-6 gap-y-2', className)}>
      {/* The count of the rows on screen: dimmed with them while the next answer is read, and announced once it is in. */}
      <p className={cn('text-sm tabular-nums text-muted-foreground transition-opacity', stale && 'opacity-50')} aria-live="polite" aria-busy={inert} data-bills-count>
        {t`${shown} din ${billsCountText(total, estimated)}`}
      </p>
      {growing ? (
        <button type="button" aria-disabled={inert} onClick={() => {
            if (!stale) onChange({ page: 1, pageSize: nextStep })
          }} className={cn(SHOW_MORE_CLASS, 'mt-0 aria-disabled:opacity-40')}>
          {t`Arată încă ${Math.min(nextStep - data.pageSize, total - data.bills.length)}`}
          <span aria-hidden="true">&nbsp;↓</span>
        </button>
      ) : data.totalPages <= 1 ? null : gate === 'sign-in' || gate === 'renew' ? (
        <SignInToSeeMore state={gate} />
      ) : (
        <nav aria-label={t`Paginile listei de proiecte`} className="flex items-center gap-1">
          <button type="button" aria-label={t`Prima pagină`} aria-disabled={inert} disabled={data.page <= 1} onClick={() => toPage(1)} className={PAGE_BUTTON}>
            <ChevronsLeft aria-hidden="true" className="size-4" />
          </button>
          <button type="button" aria-label={t`Pagina anterioară`} aria-disabled={inert} disabled={data.page <= 1} onClick={() => toPage(data.page - 1)} className={PAGE_BUTTON}>
            <ChevronLeft aria-hidden="true" className="size-4" />
          </button>
          <span className="px-2 text-sm tabular-nums text-muted-foreground">
            {data.totalEstimated ? t`pagina ${data.page}` : t`pagina ${data.page} din ${formatCount(data.totalPages)}`}
          </span>
          <button type="button" aria-label={t`Pagina următoare`} aria-disabled={inert} disabled={held || data.page >= data.totalPages} onClick={() => toPage(data.page + 1)} className={PAGE_BUTTON}>
            <ChevronRight aria-hidden="true" className="size-4" />
          </button>
          {data.totalEstimated ? null : (
            <button type="button" aria-label={t`Ultima pagină`} aria-disabled={inert} disabled={held || data.page >= data.totalPages} onClick={() => toPage(data.totalPages)} className={PAGE_BUTTON}>
              <ChevronsRight aria-hidden="true" className="size-4" />
            </button>
          )}
        </nav>
      )}
    </div>
  )
}

// A whole tap target on a phone, a plain text link from `sm`.
const SOURCE_LINK = 'inline-flex min-h-11 items-center font-medium text-foreground underline-offset-4 hover:underline sm:min-h-0'

/** The source, said once for the page (the frame puts it beside the title from `lg`), with the caveats behind one marker. */
export function BillsSourceLine() {
  const opensNewTab = t`(se deschide într-o filă nouă)`
  return (
    <p className="flex max-w-[60ch] flex-wrap items-center gap-x-1.5 text-sm text-muted-foreground lg:max-w-xs lg:justify-end lg:text-right">
      <span>{t`Sursa:`}</span>
      <a href="https://www.cdep.ro/pls/legis/legis_pck.home" target="_blank" rel="noopener noreferrer" className={SOURCE_LINK}>
        {t`Camera Deputaților`}
        <span aria-hidden="true">&nbsp;↗</span>
        <span className="sr-only"> {opensNewTab}</span>
      </a>
      <span>{t`și`}</span>
      <a href="https://www.senat.ro/Legis/lista.aspx" target="_blank" rel="noopener noreferrer" className={SOURCE_LINK}>
        {t`Senatul României`}
        <span aria-hidden="true">&nbsp;↗</span>
        <span className="sr-only"> {opensNewTab}</span>
      </a>
      <HubInfoNote label={t`Despre aceste date`}>
        <p>{t`Stadiul fiecărui proiect este unul din cinci: în lucru, lege, respins, retras, clasat. Lângă el, pe ecran lat, stadiul în cuvintele sursei.`}</p>
        <p>{t`Numerele de pe stadii sunt exacte și urmează căutarea și celelalte filtre.`}</p>
        <p>{t`Data este ziua ultimei etape publicate. Un proiect pentru care sursa nu a publicat nicio dată apare „fără dată publicată”.`}</p>
        <p>{t`Inițiatorul este clasificarea noastră, nu un câmp publicat de Parlament.`}</p>
        <p>{t`Căutarea se face în titlu și în număr (de ex. PL 785/2026), cu sau fără diacritice.`}</p>
      </HubInfoNote>
    </p>
  )
}
