import { useEffect, useState } from 'react'
import { t } from '@lingui/core/macro'
import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowDown, Download } from 'lucide-react'
import { SignInToSeeMore } from '@/components/auth/sign-in-to-see-more'
import { usePagingGate } from '@/components/auth/use-paging-gate'
import { IndicatorToggle } from '@/components/landing-skin/indicator-toggle'
import { MonoLabel } from '@/components/landing-skin/mono-label'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { fetchLegalAnalytics, LegalAnalyticsError } from '@/features/legal/api/legal-analytics-api'
import { CrossGrid, RankedTable, StackedYears } from '@/features/legal/components/analytics/analytics-charts'
import { AnalyticsProblem } from '@/features/legal/components/analytics/analytics-notes'
import { LinksView } from '@/features/legal/components/analytics/legislation-analysis'
import { LEGAL_ANALYTICS_NAMING_CACHE, retryLegalAnalytics, retryLegalAnalyticsOnMount, useLegalAnalytics } from '@/features/legal/hooks/use-legislation-analytics'
import { fmt, pct } from '@/features/legal/lib/analytics-format'
import { KIND_LABEL, TYPE_LABEL } from '@/features/legal/lib/analytics-labels'
import { readingSentence } from '@/features/legal/lib/analytics-notes-text'
import { API_ORDER, type Order } from '@/features/legal/lib/analytics-question'
import { labelOfKey, rankedOf } from '@/features/legal/lib/analytics-view'
import { everyYear, undrawnActs } from '@/features/legal/lib/analytics-years'
import { isAuthRequired } from '@/lib/api/auth-required'
import { AUTH_SCOPED_META } from '@/lib/auth/auth-scope'
import { downloadMapDataCsv } from '@/lib/map-data-csv'
import { cn } from '@/lib/utils'
import type { LegalAnalyticsActRow, LegalAnalyticsArgs, LegalAnalyticsHead } from '@/schemas/legal-analytics'
import { BAND_FIRST_YEAR, DATA_TABS, TABS, chartRead2, crossOf, csvOf, filterArgs2, isDataTab, pick, pickedKey, type DataTab, type Question2, type Tab } from './analytics2.model'

type Move = (next: Question2) => void

const TAB_LABEL: Readonly<Record<Tab, string>> = {
  felul: 'Ce fac',
  emitent: 'Emitenți',
  tip: 'Tip',
  dinamica: 'Versiuni',
  legaturi: 'Legături',
  acte: 'Actele',
}

/** What a tab's rows are, in the table's head. */
const ROW_NAME: Readonly<Record<DataTab, string>> = {
  felul: 'Ce fac actele',
  emitent: 'Emitent',
  tip: 'Tip',
  dinamica: 'Versiuni listate',
}

/**
 * What the reader should know about a tab's rows, said once under its table. The families' line names its two
 * remainders from the answer itself: acts with no issuer in the source, and issuers outside the reviewed list.
 */
function coverage(q: Question2, head: LegalAnalyticsHead | undefined, answer: { readonly rows: readonly { readonly key: string | null; readonly acts: number }[]; readonly total: number }): string {
  if (q.vedere === 'felul') return readingSentence(head?.rules['felul'])
  const derived = t`La legi, ordonanțe și decrete emitentul e derivat din tip și dată.`
  if (q.vedere === 'emitent' && q.familii) {
    const share = (key: string) => pct((answer.rows.find((row) => row.key === key)?.acts ?? 0) / Math.max(answer.total, 1))
    return `${t`Familiile grupează emitenții după o listă verificată; ${share('fara_emitent')} din acte nu au emitent în sursă, ${share('altele')} au un emitent din afara listei.`} ${derived}`
  }
  if (q.vedere === 'emitent') return `${t`Emitenții sunt linii (denumiri succesive unite).`} ${derived}`
  if (q.vedere === 'tip') return t`Tipul normalizat al actului. „Tip nerecunoscut”: acte fără tip declarat în sursă.`
  return t`Versiuni listate de Portal: datele distincte la care Portalul a listat o versiune consolidată (neoficială).`
}

// ────────────────────────────────────────────────────────────── the tabs ──

/** The tabs' row: a scroller on a phone, the tab shown underlined. */
export function AnswerTabs({ q, move }: { readonly q: Question2; readonly move: Move }) {
  return (
    <div role="tablist" aria-label={t`Răspunsul`} className="hide-scrollbar flex max-w-full gap-5 overflow-x-auto shadow-[inset_0_-1px_0_hsl(var(--border))]">
      {TABS.map((tab) => {
        const active = q.vedere === tab
        return (
          <button
            key={tab}
            type="button"
            role="tab"
            aria-selected={active}
            // the issuers open on their ten families; a tab that names acts is read as a table
            onClick={() => move({ ...q, vedere: tab, familii: tab === 'emitent' ? q.familie === null && q.emitent === null : q.familii, forma: isDataTab(tab) ? q.forma : 'clasament' })}
            className={cn(
              'min-h-11 shrink-0 border-b-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
              active ? 'border-primary font-medium text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground',
            )}
          >
            {TAB_LABEL[tab]}
          </button>
        )
      })}
    </div>
  )
}

/** The tab's level, coarse to fine, where it has two. */
function LevelToggle({ q, move, head }: { readonly q: Question2; readonly move: Move; readonly head: LegalAnalyticsHead | undefined }) {
  if (q.vedere === 'felul') {
    const kinds = head ? Object.keys(head.values.felulKinds).length : 0
    return (
      <IndicatorToggle<'grupe' | 'feluri'>
        label={t`Nivelul`}
        value={q.fin ? 'feluri' : 'grupe'}
        onChange={(level) => move({ ...q, fin: level === 'feluri' })}
        options={[
          { key: 'grupe', label: t`grupe` },
          { key: 'feluri', label: kinds ? t`feluri (${String(kinds)})` : t`feluri` },
        ]}
      />
    )
  }
  if (q.vedere === 'emitent') {
    return (
      <IndicatorToggle<'familii' | 'emitenti'>
        label={t`Nivelul`}
        value={q.familii ? 'familii' : 'emitenti'}
        onChange={(level) => move({ ...q, familii: level === 'familii' })}
        options={[
          { key: 'familii', label: t`familii` },
          { key: 'emitenti', label: head ? t`emitenți (${fmt(head.issuerCount)})` : t`emitenți` },
        ]}
      />
    )
  }
  return null
}

// ──────────────────────────────────────────────────────────── the answer ──

/** The answer of the tab, in the form the bar chose: ranked, in time, crossed; the links; the acts. */
export function Answer({ q, move, head, lastYearNote }: { readonly q: Question2; readonly move: Move; readonly head: LegalAnalyticsHead | undefined; readonly lastYearNote: { readonly year: number; readonly label: string } | null }) {
  const base = filterArgs2(q)
  return (
    <div>
      <AnswerTabs q={q} move={move} />
      <div className="mt-6">
        {q.vedere === 'legaturi' ? (
          <LinksView base={base} />
        ) : q.vedere === 'acte' ? (
          <ActsTab q={q} move={move} base={base} />
        ) : (
          <>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 empty:hidden">
              <LevelToggle q={q} move={move} head={head} />
              {q.forma === 'grila' ? <CrossToggle q={q} move={move} /> : null}
            </div>
            {q.forma === 'timp' ? <SeriesAnswer q={q} lastYearNote={lastYearNote} /> : q.forma === 'grila' ? <GridAnswer q={q} /> : <RankAnswer q={q} move={move} head={head} />}
          </>
        )}
      </div>
    </div>
  )
}

function RankAnswer({ q, move, head }: { readonly q: Question2; readonly move: Move; readonly head: LegalAnalyticsHead | undefined }) {
  const tab = q.vedere as DataTab
  const [, args] = chartRead2(q) ?? ['breakdown', filterArgs2(q)]
  const answer = useLegalAnalytics('breakdown', args)
  if (answer.error) return <AnalyticsProblem error={answer.error} />
  const b = answer.data?.data
  if (!b) return <div className="h-64 animate-pulse bg-muted/40" aria-hidden="true" />
  const rows = rankedOf(b.lens, b.rows, b.total)
  const download = () =>
    downloadMapDataCsv(
      csvOf(
        [ROW_NAME[tab], 'acte', 'total_selectie', 'strat'],
        // the rows the layer left out are a row too: the file's counts add up to the selection
        [...rows.map((r) => [r.label, r.n, b.total, answer.data?.layer.layerId ?? '']), ...(b.rest > 0 ? [['(restul, nelistat)', b.rest, b.total, answer.data?.layer.layerId ?? '']] : [])],
      ),
      `legislatie-${tab}.csv`,
    )
  return (
    <div>
      <RankedTable rows={rows} total={b.total} limit={b.lens === 'issuer' ? 50 : 30} caption={ROW_NAME[tab]} denominator={coverage(q, head, b)} truncated={b.truncated} pickedKey={pickedKey(q)} onPick={(key) => move(pick(q, key))} />
      <button type="button" onClick={download} className="mt-2 inline-flex min-h-11 items-center gap-1.5 text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline sm:min-h-0">
        <Download className="size-3.5" aria-hidden="true" />
        {t`Descarcă tabelul (CSV)`}
      </button>
    </div>
  )
}

function SeriesAnswer({ q, lastYearNote }: { readonly q: Question2; readonly lastYearNote: { readonly year: number; readonly label: string } | null }) {
  const tab = q.vedere as DataTab
  const [every, setEvery] = useState(false)
  const [, args] = chartRead2(q) ?? ['series', filterArgs2(q)]
  const answer = useLegalAnalytics('series', args)
  if (answer.error) return <AnalyticsProblem error={answer.error} />
  const s = answer.data?.data
  if (!s) return <div className="h-64 animate-pulse bg-muted/40" aria-hidden="true" />
  const served = s.years.map((y) => ({ year: y.year, values: y.acts }))
  // A chosen period is drawn whole. Without one the chart starts in 1990 (few acts are older) unless the reader
  // asks for every year; what is not drawn is counted under it.
  const firstServed = served[0]?.year ?? BAND_FIRST_YEAR
  const bounds = q.an ? { from: q.an.from, to: q.an.to } : every ? {} : { from: Math.max(BAND_FIRST_YEAR, firstServed) }
  const drawn = everyYear(served, s.keys.length + 1, bounds)
  const undrawn = undrawnActs(served, drawn)
  const pending = lastYearNote && drawn.some((column) => column.year === lastYearNote.year) ? lastYearNote : undefined
  return (
    <div>
      <StackedYears
        years={drawn}
        labels={[...s.keys.map((k) => labelOfKey(s.lens, k)), t`altele`]}
        lastIsRest
        plain
        caption={t`Acte pe an, după ${ROW_NAME[tab].toLowerCase()}`}
        {...(pending ? { pendingFrom: pending } : {})}
        footnote={
          <>
            {undrawn ? t`${fmt(undrawn)} acte din alți ani nu sunt pe grafic.` : null} {s.unknownYear ? t`${fmt(s.unknownYear)} acte fără an nu sunt pe grafic.` : null}
          </>
        }
      />
      {q.an === null && firstServed < BAND_FIRST_YEAR ? (
        <button type="button" onClick={() => setEvery(!every)} className="mt-2 min-h-11 text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline sm:min-h-0">
          {every ? t`Arată din ${String(BAND_FIRST_YEAR)}` : t`Arată toți anii, din ${String(firstServed)}`}
        </button>
      ) : null}
    </div>
  )
}

function CrossToggle({ q, move }: { readonly q: Question2; readonly move: Move }) {
  const tab = q.vedere as DataTab
  const others = DATA_TABS.filter((other) => other !== tab)
  return (
    <div className="flex flex-wrap items-center gap-3">
      <MonoLabel className="text-muted-foreground">{t`încrucișat cu`}</MonoLabel>
      <IndicatorToggle<DataTab> label={t`A doua privire`} value={crossOf(q)} onChange={(cu) => move({ ...q, cu })} options={others.map((key) => ({ key, label: TAB_LABEL[key] }))} />
    </div>
  )
}

function GridAnswer({ q }: { readonly q: Question2 }) {
  const tab = q.vedere as DataTab
  const [, args] = chartRead2(q) ?? ['grid', filterArgs2(q)]
  const answer = useLegalAnalytics('grid', args)
  if (answer.error) return <AnalyticsProblem error={answer.error} />
  const g = answer.data?.data
  if (!g) return <div className="h-64 animate-pulse bg-muted/40" aria-hidden="true" />
  return <CrossGrid rows={rankedOf(g.lens, g.rows, g.total)} cols={[...g.cols.map((c) => labelOfKey(g.by, c.key)), t`altele`]} cells={g.cells} total={g.total} rowCaption={ROW_NAME[tab]} />
}

// ────────────────────────────────────────────────────────────── the acts ──

/** The paged acts lists' keys start here: one list is mounted at a time, and none outlives its view. */
const PAGED_ACTS_KEY = ['legal', 'analytics', 'acts', 'paged'] as const

const ORDER_COLUMNS: readonly { readonly order: Order; readonly label: string; readonly title: string; readonly value: (a: LegalAnalyticsActRow) => number | null }[] = [
  { order: 'modificari', label: 'Modificări', title: 'De câte ori e numit ca țintă în titlul unui act care îl modifică', value: (a) => a.amended },
  { order: 'decizii', label: 'Decizii', title: 'În câte decizii ale instanțelor e numit, după titlurile lor', value: (a) => a.court },
  { order: 'versiuni', label: 'Versiuni', title: 'La câte date a listat Portalul o versiune consolidată', value: (a) => a.versions },
  { order: 'citari', label: 'Citări', title: 'Câte acte din corpus îl citează', value: (a) => a.cited },
  { order: 'an', label: 'An', title: 'Anul actului', value: (a) => a.year },
]

/**
 * The acts of the selection, as a tab: a column's head orders by it. On a phone the name and the ordering figure;
 * the other figures on a line under the name. The first page for everyone, the next ones for a signed-in visitor.
 */
function ActsTab({ q, move, base }: { readonly q: Question2; readonly move: Move; readonly base: LegalAnalyticsArgs }) {
  const args = { ...base, order: API_ORDER[q.ordine] }
  const client = useQueryClient()
  const pages = useInfiniteQuery({
    queryKey: [...PAGED_ACTS_KEY, args] as const,
    queryFn: ({ pageParam, signal }) => fetchLegalAnalytics('acts', pageParam === null ? args : { ...args, cursor: pageParam }, signal),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.data.next,
    // The view names acts: nothing of it is kept.
    ...LEGAL_ANALYTICS_NAMING_CACHE,
    retry: retryLegalAnalytics,
    retryOnMount: retryLegalAnalyticsOnMount,
    meta: AUTH_SCOPED_META,
  })
  const nextFailed = pages.isFetchNextPageError
  // a cursor of an earlier layer: the list starts again under the new one
  const cursorRefused = nextFailed && pages.error instanceof LegalAnalyticsError && pages.error.kind === 'invalid' && pages.error.field === 'cursor'
  const signInRefused = nextFailed && isAuthRequired(pages.error)
  useEffect(() => {
    if (cursorRefused) void client.resetQueries({ queryKey: PAGED_ACTS_KEY })
  }, [cursorRefused, client])
  const first = pages.data?.pages[0]?.data
  // only rows read since this list mounted
  const verified = pages.isFetchedAfterMount && (!pages.isError || pages.isFetchNextPageError)
  const gate = usePagingGate({ hasMore: verified && pages.hasNextPage, error: nextFailed ? pages.error : null })
  const rows = verified ? (pages.data?.pages.flatMap((p) => p.data.rows) ?? []) : []
  const hidden = first?.hidden ?? 0
  const current = ORDER_COLUMNS.find((column) => column.order === q.ordine) ?? ORDER_COLUMNS[0]
  if (pages.error && !pages.isFetchNextPageError) return <AnalyticsProblem error={pages.error} />
  const figure = (value: number | null) => (value ? fmt(value) : '—')
  return (
    <div>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-10">
              <MonoLabel>#</MonoLabel>
            </TableHead>
            <TableHead className="w-full">{t`Act`}</TableHead>
            <TableHead className="hidden whitespace-nowrap lg:table-cell">{t`Ce face`}</TableHead>
            {ORDER_COLUMNS.map((column) => {
              const active = column.order === q.ordine
              return (
                <TableHead key={column.order} aria-sort={active ? 'descending' : 'none'} className={cn('text-right', !active && 'hidden sm:table-cell')}>
                  <button type="button" title={column.title} onClick={() => move({ ...q, ordine: column.order })} className={cn('inline-flex min-h-11 items-center gap-1 whitespace-nowrap underline-offset-4 hover:underline', active ? 'font-semibold text-foreground' : 'text-muted-foreground')}>
                    {column.label}
                    {active ? <ArrowDown className="size-3.5" aria-hidden="true" /> : null}
                  </button>
                </TableHead>
              )
            })}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((a, j) => (
            <TableRow key={a.actId}>
              <TableCell className="py-2 align-top font-mono text-xs tabular-nums text-muted-foreground">{j + 1}</TableCell>
              <TableCell className="w-full max-w-0 py-2">
                <a href={`/legislation/acts/${a.actId}`} className="block truncate font-medium underline-offset-4 hover:underline">
                  {a.citation}
                </a>
                <span className="block truncate text-xs text-muted-foreground">
                  {[a.title && a.title !== a.citation ? a.title : null, a.issuer ?? t`fără emitent`].filter(Boolean).join(' · ')}
                </span>
                {/* a phone shows one figure column: the others are said here */}
                <span className="mt-0.5 block text-xs tabular-nums text-muted-foreground sm:hidden">
                  {ORDER_COLUMNS.filter((column) => column.order !== q.ordine && column.order !== 'an')
                    .map((column) => `${column.label.toLowerCase()} ${figure(column.value(a))}`)
                    .join(' · ')}
                </span>
              </TableCell>
              <TableCell className="hidden whitespace-nowrap py-2 text-sm text-muted-foreground lg:table-cell">
                {a.guess ? (
                  <>
                    {t`încadrare nesigură`}
                    <span className="block text-xs">{t`probabil: ${KIND_LABEL[a.guess.kind] ?? a.guess.kind}`}</span>
                  </>
                ) : (
                  (KIND_LABEL[a.kind] ?? a.kind)
                )}
                <span className="block text-xs">{TYPE_LABEL[a.type] ?? a.type}</span>
              </TableCell>
              {ORDER_COLUMNS.map((column) => (
                <TableCell key={column.order} className={cn('py-2 text-right tabular-nums', column.order === q.ordine ? 'font-medium text-foreground' : 'hidden text-muted-foreground sm:table-cell')}>
                  {column.order === 'an' ? (a.year ?? '—') : figure(column.value(a))}
                </TableCell>
              ))}
            </TableRow>
          ))}
          {!verified && !pages.error
            ? Array.from({ length: 8 }, (_, j) => (
                <TableRow key={j}>
                  <TableCell colSpan={8} className="py-2">
                    <span className="block h-9 animate-pulse bg-muted/40" />
                  </TableCell>
                </TableRow>
              ))
            : null}
        </TableBody>
      </Table>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground">
        <p>
          {first ? t`1–${fmt(rows.length)} din ${fmt(first.total)} acte, după ${(current?.label ?? '').toLowerCase()}.` : null} {hidden ? t`${fmt(hidden)} acte ale selecției nu pot fi afișate (restricționate după calcul).` : null}{' '}
          {nextFailed && !cursorRefused && !signInRefused ? <span role="status">{t`Următoarele acte nu s-au încărcat. Cele de mai sus rămân; încearcă din nou.`}</span> : null}
        </p>
        {gate === 'sign-in' || gate === 'renew' ? (
          <SignInToSeeMore state={gate} />
        ) : gate === 'open' && verified && pages.hasNextPage ? (
          <button type="button" className="min-h-11 border px-4 text-sm hover:bg-muted" disabled={pages.isFetchingNextPage} onClick={() => void pages.fetchNextPage()}>
            {t`Mai multe acte`}
          </button>
        ) : null}
      </div>
    </div>
  )
}

/** A share of a selection for a figure: a dash for an empty selection. */
export const shareText = (n: number, total: number): string => (total > 0 ? pct(n / total) : '—')
