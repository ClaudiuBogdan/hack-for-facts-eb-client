import { t } from '@lingui/core/macro'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { cn } from '@/lib/utils'
import { useAnalyticsFormat } from '../lib/analytics-format'
import { lineStyle } from '../lib/lines'
import { MAYORALTY_YEARS, isDerivedMayoraltyYear } from '../lib/mayoralties'
import type { mayoraltyRanking } from '../lib/mayoralty-ranking'

function foldedNames(others: readonly string[]) {
  const names = others.slice(0, 10).join(', ')
  const rest = others.length - 10
  return rest > 0 ? t`${names} și încă ${rest}` : names
}

export function MayoraltyRankingTable({ ranking }: { readonly ranking: ReturnType<typeof mayoraltyRanking> }) {
  const { n } = useAnalyticsFormat()
  const sticky = 'sticky left-0 z-10 w-36 bg-background sm:w-64'
  return (
    <Table className="min-w-[36rem] table-fixed tabular-nums sm:min-w-[44rem]" aria-label={t`Primării câștigate de fiecare partid sau alianță`}>
      <TableHeader>
        <TableRow>
          <TableHead scope="col" className={sticky}>{t`Partid sau alianță`}</TableHead>
          {MAYORALTY_YEARS.map(year => (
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
                <span className="min-w-0 wrap-anywhere">{row.label}{row.key === 'other' && <span className="sr-only"> {foldedNames(ranking.others)}</span>}</span>
              </span>
            </TableHead>
            {row.counts.map((count, i) => <TableCell key={MAYORALTY_YEARS[i]} className={cn('text-right', count === null && 'text-muted-foreground')}>{count === null ? '—' : n(count)}</TableCell>)}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}
