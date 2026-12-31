import { Link } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { MonoLabel } from '@/components/landing-skin/mono-label'
import { dayText, moneyText } from '@/features/procurement/lib/home-format'
import type { SupplierAwardRecord } from '@/features/procurement/lib/supplier-awards-model'
import { cn } from '@/lib/utils'

/** What the supplier's prototype took from its page of before 29 December 2026: the page lists its contracts by notice now. */

export type SupplierGrain = 'directe' | 'contracte'

const LIST = 'divide-y divide-border/70 border-y border-border/70'
const ROW = 'group grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-4 px-1'
const ROW_LINK = 'transition-colors hover:bg-muted/40 focus-visible:bg-muted/40'

/**
 * The largest contract awards read, one per row, the whole row the award's
 * page (`/procurement/contract-awards/$recordId`): what was bought, from
 * whom, and — on a joint award — with whom, as the API shows each winner.
 * The firm itself is never named: the page is its.
 */
export function AwardRecordList({
  records,
  fallbackTitle,
  className,
}: {
  readonly records: readonly SupplierAwardRecord[]
  /** What a record with no title is called: its category. */
  readonly fallbackTitle: (record: SupplierAwardRecord) => string | null
  readonly className?: string
}) {
  return (
    <ol className={cn(LIST, className)}>
      {records.map((record) => {
        const title = record.title ?? fallbackTitle(record) ?? t`Fără titlu publicat`
        const partners = record.partners.map((partner) => partner.label)
        return (
          <li key={record.recordId}>
            <Link to="/procurement/contract-awards/$id" params={{ id: record.recordId }} className={cn(ROW, ROW_LINK, 'py-3')}>
              <span className="min-w-0">
                <span className="line-clamp-2 text-sm font-medium leading-snug text-foreground group-hover:underline group-hover:underline-offset-4">{title}</span>
                {record.buyer ? (
                  <span className="mt-1 block truncate text-xs text-muted-foreground">
                    <span className="sr-only">{t`Cumpărător:`} </span>
                    {record.buyer.label}
                  </span>
                ) : null}
                {partners.length > 0 ? <span className="mt-0.5 block truncate text-xs text-muted-foreground">{t`cu ${partners.join(', ')}`}</span> : null}
              </span>
              <span className="text-right">
                <span className="block whitespace-nowrap text-sm font-semibold tabular-nums text-foreground">{record.amountLei === null ? '—' : moneyText(record.amountLei)}</span>
                {record.valueKind === 'framework_ceiling' ? <MonoLabel className="block whitespace-nowrap text-muted-foreground">{t`valoare maximă`}</MonoLabel> : null}
                <MonoLabel className="block whitespace-nowrap text-muted-foreground">{record.day ? dayText(record.day) : ''}</MonoLabel>
              </span>
            </Link>
          </li>
        )
      })}
    </ol>
  )
}
