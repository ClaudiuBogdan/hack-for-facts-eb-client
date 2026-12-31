import { t } from '@lingui/core/macro'
import { cn } from '@/lib/utils'
import type { AnalyticsUrlSearch } from '../../lib/analytics-model'
import { AnalyticsLink } from '../supplier/supplier-parts'
import type { RankLine } from './rank-lines'

export function CompactRank({ lines, label, className }: { readonly lines: readonly RankLine[]; readonly label: string; readonly className?: string }) {
  return (
    <ol aria-label={label} className={cn('divide-y divide-border/70 border-y border-border/70', className)}>
      {lines.map((line) => (
        <li key={line.key} className="relative grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-4 px-2 py-2.5">
          {line.fraction !== null ? (
            <span aria-hidden="true" className="absolute inset-y-0 left-0 bg-primary/10" style={{ width: `${Math.min(100, Math.max(line.fraction * 100, 0.5))}%` }} />
          ) : null}
          <span className="relative min-w-0 text-sm text-foreground">
            <span className="font-medium">{line.name}</span>
            {line.note ? <span className="ml-2 whitespace-nowrap text-xs tabular-nums text-muted-foreground">{line.note}</span> : null}
          </span>
          <span className="relative whitespace-nowrap text-right text-sm font-semibold tabular-nums text-foreground">{line.figure}</span>
        </li>
      ))}
    </ol>
  )
}

/** The lei between an institution and a firm, as the way to the purchases they are the sum of; as tall as its row. */
export function PairPurchasesLink({
  search,
  buyer,
  firm,
  money,
}: {
  readonly search: AnalyticsUrlSearch | null
  readonly buyer: string
  readonly firm: string
  readonly money: string
}) {
  return (
    <AnalyticsLink
      search={search}
      hint={t`ce a cumpărat ${buyer} direct de la ${firm} în perioadă, în analiză`}
      kind="pair-direct"
      className="-my-2.5 inline-block rounded-[1px] py-2.5 underline decoration-foreground/30 underline-offset-4 transition-colors hover:decoration-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      {money}
    </AnalyticsLink>
  )
}
