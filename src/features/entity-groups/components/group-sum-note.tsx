import { plural, t } from '@lingui/core/macro'
import { useQuery } from '@tanstack/react-query'
import { Info } from 'lucide-react'

import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { formatNormalizedValue } from '@/lib/utils'
import type { ReportPeriodInput } from '@/schemas/reporting'
import { groupBreakdownQueryOptions, transferFigures, type GroupFilterBase } from '../api/group-queries'

/**
 * „Ce înseamnă suma": one marker that opens a note on what the group's figures add up. The amount on the transfer
 * codes comes from the expense rows the breakdown reads too (one request); until they answer, that sentence is left
 * out. Self-contained on purpose: client-dev-polish's two lines replace it later.
 */
export function GroupSumNote({ base, reportPeriod, memberCount }: { readonly base: GroupFilterBase; readonly reportPeriod: ReportPeriodInput; readonly memberCount: number }) {
  const expenseRows = useQuery(groupBreakdownQueryOptions(base, reportPeriod, 'ch'))
  const transfers = expenseRows.data === undefined ? null : transferFigures(expenseRows.data).transfers
  const amount = transfers === null ? null : formatNormalizedValue(transfers, { normalization: base.measure, currency: 'RON', inflation_adjusted: false, show_period_growth: false }, 'compact')
  return (
    <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
      <span>{t`Ce înseamnă suma`}</span>
      <Popover>
        <PopoverTrigger asChild>
          <button
            type="button"
            aria-label={t`Despre suma grupului și transferuri`}
            className="inline-flex h-7 w-7 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
          >
            <Info className="h-4 w-4" aria-hidden="true" />
          </button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-80 max-w-[calc(100vw-2rem)] text-sm leading-6" data-testid="entity-group-note">
          <p>
            {t`Sumele adună rapoartele ${plural(memberCount, { one: 'celei # instituții', few: 'celor # instituții', other: 'celor # de instituții' })}, așa cum apar pe paginile lor.`}{' '}
            {amount === null ? null : <>{t`Transferurile către instituții publice sunt incluse: ${amount} din cheltuieli (codurile 51.01 și 51.02).`} </>}
            {t`Datele nu arată cine a primit un transfer, așa că banii trecuți de la un membru la altul nu pot fi separați.`}
          </p>
        </PopoverContent>
      </Popover>
    </div>
  )
}
