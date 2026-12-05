import { Trans } from '@lingui/react/macro'
import type { ReactNode } from 'react'
import { yValueFormatter } from '@/components/charts/components/chart-renderer/utils'
import { cn } from '@/lib/utils'
import { Skeleton } from '@/components/ui/skeleton'

export function TreemapToolbar({ children, actions }: { readonly children: ReactNode; readonly actions?: ReactNode }) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div className="overflow-x-auto max-w-[calc(100vw-2rem)] sm:max-w-[calc(100vw-8rem)] md:max-w-[calc(100vw-12rem)]">
        <div className="flex items-center w-fit">{children}</div>
      </div>
      <div className="flex gap-2 flex-shrink-0">{actions}</div>
    </div>
  )
}

export function TreemapPlotFrame({ children, className }: { readonly children: ReactNode; readonly className?: string }) {
  return <div className={cn('relative h-[600px] w-full', className)}>{children}</div>
}

function TreemapTotalLines({ compact, standard }: { readonly compact: string; readonly standard: string }) {
  return (
    <div className="flex flex-col items-center gap-2 text-center">
      <div className="text-sm sm:text-xl font-semibold">
        <Trans>Total</Trans>: <span className="font-bold">{compact}</span>
      </div>
      <div className="text-sm text-muted-foreground">
        <span className="font-mono">{standard}</span>
      </div>
    </div>
  )
}

export function TreemapTotal({ total, unit }: { readonly total: number; readonly unit: string }) {
  return <TreemapTotalLines compact={yValueFormatter(total, unit, 'compact')} standard={yValueFormatter(total, unit, 'standard')} />
}

/** Entity treemaps have no chart-link action. Keep the plot and its visible totals in flow while it loads. */
export function EntityTreemapPending(props:
  | { readonly nodes: readonly { readonly value: number }[]; readonly unit: string }
  | { readonly hasRows: boolean }
) {
  const hasRows = 'nodes' in props ? props.nodes.length > 0 : props.hasRows
  return (
    <div className="w-full space-y-0.75" aria-busy="true">
      <TreemapToolbar><Skeleton className="h-6 w-32" /></TreemapToolbar>
      <TreemapPlotFrame><Skeleton className="h-full w-full" /></TreemapPlotFrame>
      {hasRows && (
        <div className="mt-4">
          {'nodes' in props ? (
            <TreemapTotal total={props.nodes.reduce((sum, node) => sum + (Number.isFinite(node.value) ? node.value : 0), 0)} unit={props.unit} />
          ) : (
            <div className="invisible" aria-hidden="true"><TreemapTotalLines compact=" " standard=" " /></div>
          )}
        </div>
      )}
    </div>
  )
}
