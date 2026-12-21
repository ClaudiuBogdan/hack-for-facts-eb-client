import { useState } from 'react'
import { t } from '@lingui/core/macro'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { cn } from '@/lib/utils'
import { useAnalyticsFormat } from '../lib/analytics-format'
import { lineStyle } from '../lib/lines'
import { MAYORALTY_YEARS, isDerivedMayoraltyYear } from '../lib/mayoralties'
import type { mayoraltyRanking } from '../lib/mayoralty-ranking'

/**
 * Newest year first on every screen (owner, 21 December 2026), so on a phone the year the ranking is sorted by is the
 * first in view. Only the display order changes: `counts` stay oldest first, read here by each year's index.
 */
const COLUMNS = MAYORALTY_YEARS.map((year, index) => ({ year, index })).reverse()

/**
 * A name cut to two lines (owner, 21 December 2026). The full name stays in the text, so it is the accessible name;
 * hover shows it through `title`, and a tap opens or cuts that row's name again.
 */
function RowName({ label }: { readonly label: string }) {
  const [open, setOpen] = useState(false)
  return (
    <button type="button" title={label} aria-expanded={open} onClick={() => setOpen(!open)} className={cn('min-w-0 text-left wrap-anywhere', !open && 'line-clamp-2')}>
      {label}
    </button>
  )
}

/**
 * `labelledBy` is the section title's id: it names the table and its scroll box, which takes keyboard focus so Safari
 * and Firefox users can scroll it. The box is a group, not a region: the section is already the landmark by that name.
 * The pooled lines are listed, with their five-year totals, under the table.
 */
export function MayoraltyRankingTable({ ranking, labelledBy }: { readonly ranking: ReturnType<typeof mayoraltyRanking>; readonly labelledBy: string }) {
  const { n } = useAnalyticsFormat()
  const sticky = 'sticky left-0 z-10 w-36 bg-background sm:w-64'
  return (
    <>
      <div role="group" aria-labelledby={labelledBy} tabIndex={0} className="overflow-x-auto rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <Table containerClassName="overflow-visible" className="min-w-[36rem] table-fixed tabular-nums sm:min-w-[44rem]" aria-labelledby={labelledBy}>
          <TableHeader>
            <TableRow>
              <TableHead scope="col" className={sticky}>{t`Partid sau alianță`}</TableHead>
              {COLUMNS.map(({ year }) => (
                <TableHead key={year} scope="col" className="py-2 text-right align-top">
                  {year}{isDerivedMayoraltyYear(year) && <span className="block text-xs"> {t`(rezultat derivat din voturi)`}</span>}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {ranking.rows.map(row => (
              <TableRow key={row.key}>
                <TableHead scope="row" className={cn(sticky, 'py-2 text-foreground')}>
                  <span className="flex items-start gap-1.5">
                    <span aria-hidden="true" className={cn('mt-1 size-2.5 shrink-0 rounded-[2px]', row.key === 'missing' ? 'border border-dashed border-muted-foreground' : lineStyle(row.line).swatch)} />
                    <RowName label={row.label} />
                  </span>
                </TableHead>
                {COLUMNS.map(({ year, index }) => {
                  const count = row.counts[index] ?? null
                  return <TableCell key={year} className={cn('text-right', count === null && 'text-muted-foreground')}>{count === null ? '—' : n(count)}</TableCell>
                })}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      {ranking.others.length ? (
        <details className="mt-4 text-sm">
          <summary className="cursor-pointer font-medium text-foreground">{t`Ce cuprinde „Alte liste”`}</summary>
          <ul className="mt-2 space-y-1 tabular-nums text-muted-foreground">
            {ranking.others.map(({ key, label, total }) => <li key={key}>{label}: {n(total)}</li>)}
          </ul>
        </details>
      ) : null}
    </>
  )
}
