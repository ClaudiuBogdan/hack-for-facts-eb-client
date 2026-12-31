import { Link } from '@tanstack/react-router'
import { useEffect, useId } from 'react'
import { t } from '@lingui/core/macro'
import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowDown } from 'lucide-react'
import { SignInToSeeMore } from '@/components/auth/sign-in-to-see-more'
import { usePagingGate } from '@/components/auth/use-paging-gate'
import { MonoLabel } from '@/components/landing-skin/mono-label'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { isAuthRequired } from '@/lib/api/auth-required'
import { AUTH_SCOPED_META } from '@/lib/auth/auth-scope'
import { cn } from '@/lib/utils'
import type { LegalAnalyticsActRow, LegalAnalyticsArgs } from '@/schemas/legal-analytics'
import { fetchLegalAnalytics, LegalAnalyticsError } from '../../api/legal-analytics-api'
import { LEGAL_ANALYTICS_NAMING_CACHE, retryLegalAnalytics, retryLegalAnalyticsOnMount } from '../../hooks/use-legislation-analytics'
import { fmt } from '../../lib/analytics-format'
import { kindLabel, typeLabel } from '../../lib/analytics-labels'
import { API_ORDER, type Order, type Question } from '../../lib/analytics-question'
import { actsHidden } from '../../lib/analytics-counts'
import { actsCount } from '../../lib/analytics-years-band'
import type { Move } from '../../lib/analytics-view'
import { AnalyticsProblem } from './analytics-notes'
import { keepLanguage } from '@/lib/keep-language'

/** The paged acts lists' keys start here: one list is mounted at a time, and none outlives its view. */
const PAGED_ACTS_KEY = ['legal', 'analytics', 'acts', 'paged'] as const

type OrderColumn = { readonly order: Order; readonly label: string; readonly title: string; readonly value: (a: LegalAnalyticsActRow) => number | null }

/** The figures an act is ordered by, each a column whose head orders by it; built on render, in the reader's language. */
function orderColumns(): readonly OrderColumn[] {
  return [
    { order: 'modificari', label: t`Modificări`, title: t`De câte ori e numit ca țintă în titlul unui act care îl modifică`, value: (a) => a.amended },
    { order: 'decizii', label: t`Decizii`, title: t`În câte decizii ale instanțelor e numit, după titlurile lor`, value: (a) => a.court },
    { order: 'versiuni', label: t`Versiuni`, title: t`La câte date a listat Portalul o versiune consolidată`, value: (a) => a.versions },
    { order: 'citari', label: t`Citări`, title: t`Câte acte din corpus îl citează`, value: (a) => a.cited },
    { order: 'an', label: t`An`, title: t`Anul actului`, value: (a) => a.year },
  ]
}

/**
 * The acts of the selection, as a tab: a column's head orders by it. On a phone the name and the ordering figure;
 * the other figures on a line under the name. The view names acts: only rows read since this list mounted are
 * shown, and nothing of it is kept. The first page for everyone, the next ones for a signed-in visitor; the pages
 * read are this list's own state, never the address.
 */
export function AnalysisActs({ q, move, base }: { readonly q: Question; readonly move: Move; readonly base: LegalAnalyticsArgs }) {
  const args = { ...base, order: API_ORDER[q.ordine] }
  const client = useQueryClient()
  const orderId = useId()
  const pages = useInfiniteQuery({
    // A key of its own („paged"): the acts view read once, with a limit, is another query (the front door's).
    queryKey: [...PAGED_ACTS_KEY, args] as const,
    queryFn: ({ pageParam, signal }) => fetchLegalAnalytics('acts', pageParam === null ? args : { ...args, cursor: pageParam }, signal),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.data.next,
    // The view names acts: nothing of it is kept (see the hook).
    ...LEGAL_ANALYTICS_NAMING_CACHE,
    retry: retryLegalAnalytics,
    retryOnMount: retryLegalAnalyticsOnMount,
    // Its later pages are read for one visitor: dropped when the visitor signs in, out or changes.
    meta: AUTH_SCOPED_META,
  })
  // A next page that failed leaves the pages already read on screen. The server refuses a cursor issued by an
  // earlier layer (400, field „cursor") once a new layer is published: the list starts again under the new layer.
  const nextFailed = pages.isFetchNextPageError
  const cursorRefused = nextFailed && pages.error instanceof LegalAnalyticsError && pages.error.kind === 'invalid' && pages.error.field === 'cursor'
  // A next page refused to a visitor who is not signed in (owner, 1 December 2026): the rows stay, the sign-in
  // control stands where „Mai multe acte" was. Never a refused cursor: the list does not start over.
  const signInRefused = nextFailed && isAuthRequired(pages.error)
  useEffect(() => {
    if (cursorRefused) void client.resetQueries({ queryKey: PAGED_ACTS_KEY })
  }, [cursorRefused, client])
  const first = pages.data?.pages[0]?.data
  // A refetch of the first page that failed hides the rows; a next page that failed after verified rows keeps them.
  const verified = pages.isFetchedAfterMount && (!pages.isError || pages.isFetchNextPageError)
  const gate = usePagingGate({ hasMore: verified && pages.hasNextPage, error: nextFailed ? pages.error : null })
  const rows = verified ? (pages.data?.pages.flatMap((p) => p.data.rows) ?? []) : []
  const hidden = first?.hidden ?? 0
  const columns = orderColumns()
  const current = columns.find((column) => column.order === q.ordine) ?? columns[0]
  // The list failed, or a refetch of it did: the failure, not rows kept from before.
  if (pages.error && !pages.isFetchNextPageError) return <AnalyticsProblem error={pages.error} />
  const figure = (value: number | null) => (value ? fmt(value) : '—')
  const order = (current?.label ?? '').toLowerCase()
  const listed = fmt(rows.length)
  const total = actsCount(first?.total ?? 0)
  return (
    <div>
      {/* On a phone the figure columns but the ordering one are hidden: the order is chosen here. */}
      <div className="mb-3 flex items-center gap-3 sm:hidden">
        <label htmlFor={orderId} className="shrink-0 text-sm text-muted-foreground">
          {t`Ordonează după`}
        </label>
        <select
          id={orderId}
          value={q.ordine}
          onChange={(e) => {
            const chosen = columns.find((column) => column.order === e.target.value)
            if (chosen) move({ ...q, ordine: chosen.order })
          }}
          className="min-h-11 w-full border bg-background px-2 text-base"
        >
          {columns.map((column) => (
            <option key={column.order} value={column.order}>
              {column.label}
            </option>
          ))}
        </select>
      </div>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-10">
              <MonoLabel>#</MonoLabel>
            </TableHead>
            <TableHead className="w-full">{t`Act`}</TableHead>
            <TableHead className="hidden whitespace-nowrap lg:table-cell">{t`Ce face`}</TableHead>
            {columns.map((column) => {
              const active = column.order === q.ordine
              return (
                <TableHead key={column.order} aria-sort={active ? 'descending' : 'none'} className={cn('text-right', !active && 'hidden sm:table-cell')}>
                  <button
                    type="button"
                    title={column.title}
                    onClick={() => move({ ...q, ordine: column.order })}
                    className={cn('inline-flex min-h-11 items-center gap-1 whitespace-nowrap underline-offset-4 hover:underline', active ? 'font-semibold text-foreground' : 'text-muted-foreground')}
                  >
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
                <Link to="/legislation/acts/$actId" params={{ actId: a.actId }} search={keepLanguage as never} preload={false} reloadDocument className="block truncate font-medium underline-offset-4 hover:underline">
                  {a.citation}
                </Link>
                <span className="block truncate text-xs text-muted-foreground">{[a.title && a.title !== a.citation ? a.title : null, a.issuer ?? t`fără emitent`].filter(Boolean).join(' · ')}</span>
                {/* a phone shows one figure column: the others are said here */}
                <span className="mt-0.5 block text-xs tabular-nums text-muted-foreground sm:hidden">
                  {columns
                    .filter((column) => column.order !== q.ordine)
                    .map((column) => `${column.label.toLowerCase()} ${column.order === 'an' ? (a.year ?? '—') : figure(column.value(a))}`)
                    .join(' · ')}
                </span>
              </TableCell>
              <TableCell className="hidden whitespace-nowrap py-2 text-sm text-muted-foreground lg:table-cell">
                {a.guess ? (
                  <>
                    {t`încadrare nesigură`}
                    <span className="block text-xs">{t`probabil: ${kindLabel(a.guess.kind) ?? a.guess.kind}`}</span>
                  </>
                ) : (
                  (kindLabel(a.kind) ?? a.kind)
                )}
                <span className="block text-xs">{typeLabel(a.type) ?? a.type}</span>
              </TableCell>
              {columns.map((column) => (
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
          {verified && first ? (rows.length > 0 ? t`1–${listed} din ${total}, după ${order}.` : t`Niciun act de afișat.`) : null} {hidden ? actsHidden(hidden) : null}{' '}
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
