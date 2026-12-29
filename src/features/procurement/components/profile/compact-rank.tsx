import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

/** A ranking in one line a row: the name, a quiet count, the figure; the row's own fill says how it compares with the first. */
export interface RankLine {
  readonly key: string
  readonly name: ReactNode
  readonly note?: ReactNode
  readonly figure: ReactNode
  /** 0..1 of the first row; null draws no fill. */
  readonly fraction: number | null
}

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
