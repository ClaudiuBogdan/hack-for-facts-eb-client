import { Link } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { MonoLabel } from '@/components/landing-skin/mono-label'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { cn } from '@/lib/utils'
import type { LegalAnalyticsArgs, LegalAnalyticsLinks } from '@/schemas/legal-analytics'
import { useLegalAnalytics } from '../../hooks/use-legislation-analytics'
import { fmt, pct } from '../../lib/analytics-format'
import { linkKindLabel, linkNoteLabel, typeBandLabel } from '../../lib/analytics-labels'
import { AnalyticsProblem } from './analytics-notes'
import { keepLanguage } from '@/lib/keep-language'

/**
 * The analysis page's „Legături" tab: who amends what, the most amended, the most named by a court, and the links
 * by kind. The view names acts: only an answer read since it mounted is shown.
 */

const MATRIX_BANDS = ['legi_ordonante', 'hotarari', 'ordine', 'decizii', 'decrete', 'altele'] as const
const MATRIX_REST = ['code', 'ambiguous', 'outside_corpus', 'no_target_in_title'] as const

/** „Legături": who amends what, the most amended, the most named by a court; the link counts by kind. */
export function LinksView({ base }: { readonly base: LegalAnalyticsArgs }) {
  const answer = useLegalAnalytics('links', base)
  if (answer.error) return <AnalyticsProblem error={answer.error} />
  // The view names acts: only an answer read since this view mounted is shown (the server's privacy gate is
  // asked on every read), never one another part of the page kept.
  // and only while that read stands: a refetch that failed hides the names it showed
  const l = answer.isFetchedAfterMount && !answer.isError ? answer.data?.data : undefined
  if (!l) return <div className="h-64 animate-pulse bg-muted/40" aria-hidden="true" />
  const cell = (a: string, b: string) => l.amends.find((x) => x.sourceBand === a && x.target === b)?.links ?? 0
  const total = l.amends.reduce((s, x) => s + x.links, 0)
  const resolved = l.amends.filter((x) => (MATRIX_BANDS as readonly string[]).includes(x.target)).reduce((s, x) => s + x.links, 0)
  return (
    <div className="space-y-12">
      <div>
        <MonoLabel className="block text-muted-foreground">
          {t`cine modifică ce: actul care modifică (rând) × actul modificat (coloană)`}
        </MonoLabel>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[44rem] border-collapse text-sm">
            <thead>
              <tr>
                <th />
                {[...MATRIX_BANDS, ...MATRIX_REST].map((c) => (
                  <th
                    key={c}
                    className={cn(
                      'px-1.5 py-2 text-right align-bottom font-normal',
                      (MATRIX_REST as readonly string[]).includes(c) && 'text-muted-foreground',
                    )}
                  >
                    <MonoLabel>{typeBandLabel(c) ?? linkNoteLabel(c) ?? c}</MonoLabel>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {MATRIX_BANDS.map((a) => (
                <tr key={a} className="border-t">
                  <th className="py-1.5 pr-3 text-left font-normal">{typeBandLabel(a) ?? a}</th>
                  {[...MATRIX_BANDS, ...MATRIX_REST].map((b) => {
                    const n = cell(a, b)
                    const rest = (MATRIX_REST as readonly string[]).includes(b)
                    return (
                      <td
                        key={b}
                        className={cn(
                          'px-1.5 py-1.5 text-right tabular-nums',
                          rest ? 'text-muted-foreground' : n >= 1000 ? 'bg-primary/30' : n >= 200 ? 'bg-primary/15' : n > 0 ? 'bg-primary/5' : '',
                        )}
                      >
                        {n ? fmt(n) : '—'}
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-xs text-muted-foreground">
          {total
            ? t`${fmt(total)} trimiteri de modificare, citite din titluri; ${fmt(resolved)} (${pct(resolved / total)}) duc la un singur act din corpus. Restul, în coloanele gri: un cod numit, o țintă cu același număr la mai mulți emitenți, o țintă care lipsește din corpus, sau niciun act numit în titlu. Legile și ordonanțele sunt o singură bandă.`
            : t`Niciun act care modifică în selecție.`}
        </p>
      </div>
      <div className="grid gap-10 lg:grid-cols-2">
        <LinkList
          title={t`Cele mai modificate`}
          note={t`De câte ori e numit ca țintă în titlul unui act care modifică.`}
          rows={l.topTargets.filter((x) => x.kind === 'amends')}
        />
        <LinkList
          title={t`Cele mai numite în decizii ale instanțelor`}
          note={t`Trimiteri din titlul deciziilor, nu efecte.`}
          rows={l.topTargets.filter((x) => x.kind === 'court_names')}
        />
      </div>
      <LinkCounts links={l} />
    </div>
  )
}

function LinkList({
  title,
  note,
  rows,
}: {
  readonly title: string
  readonly note: string
  readonly rows: LegalAnalyticsLinks['topTargets']
}) {
  return (
    <div>
      <MonoLabel className="block text-muted-foreground">{title}</MonoLabel>
      <ol className="mt-3 divide-y border-y">
        {rows.slice(0, 15).map((r, j) => (
          <li key={r.target.actId}>
            <Link
              to="/legislation/acts/$actId"
              params={{ actId: r.target.actId }}
              search={keepLanguage as never}
              preload={false}
              reloadDocument
              className="grid min-h-11 w-full grid-cols-[1.5rem_minmax(0,1fr)_auto] items-center gap-2 py-1.5 text-left text-sm hover:bg-muted/50"
            >
              <span className="font-mono text-xs tabular-nums text-muted-foreground">{j + 1}</span>
              <span className="line-clamp-2">{r.target.title ?? r.target.citation}</span>
              <span className="tabular-nums">{fmt(r.links)}</span>
            </Link>
          </li>
        ))}
      </ol>
      <p className="mt-3 text-xs text-muted-foreground">{t`Primele ${String(Math.min(15, rows.length))}. ${note}`}</p>
    </div>
  )
}

/** The links by kind and what was found for each, with the days for the ordinance laws. */
export function LinkCounts({ links }: { readonly links: LegalAnalyticsLinks }) {
  const kinds = [...new Set(links.byKind.map((x) => x.kind))]
  return (
    <div>
      <MonoLabel className="block text-muted-foreground">{t`legături citite din titluri, după fel`}</MonoLabel>
      <Table className="mt-3">
        <TableHeader>
          <TableRow>
            <TableHead>
              <MonoLabel>{t`legătura`}</MonoLabel>
            </TableHead>
            <TableHead className="text-right">
              <MonoLabel>{t`act găsit`}</MonoLabel>
            </TableHead>
            <TableHead className="text-right">
              <MonoLabel>{t`altfel`}</MonoLabel>
            </TableHead>
            <TableHead className="text-right">
              <MonoLabel>{t`zile (mediana)`}</MonoLabel>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {kinds.map((k) => {
            const found = links.byKind.find((x) => x.kind === k && x.note === 'resolved')?.links ?? 0
            const other = links.byKind.filter((x) => x.kind === k && x.note !== 'resolved').reduce((s, x) => s + x.links, 0)
            const days = links.days.find((d) => d.kind === k)
            return (
              <TableRow key={k}>
                <TableCell className="py-1.5">{linkKindLabel(k) ?? k}</TableCell>
                <TableCell className="py-1.5 text-right tabular-nums">{fmt(found)}</TableCell>
                <TableCell className="py-1.5 text-right tabular-nums">{fmt(other)}</TableCell>
                <TableCell className="py-1.5 text-right tabular-nums">{days?.median != null ? fmt(days.median) : '—'}</TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
      <p className="mt-3 text-xs text-muted-foreground">
        {t`Zilele: de la prima publicare în Monitorul Oficial a actului numit la a actului care îl numește. Pentru promulgări nu sunt date: data decretului nu e în strat.`}
      </p>
    </div>
  )
}
