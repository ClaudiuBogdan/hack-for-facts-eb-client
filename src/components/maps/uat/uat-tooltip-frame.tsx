import type { ReactNode, RefObject } from 'react'
import { cn } from '@/lib/utils'

export function UatTooltipFrame({ tooltipRef, name, pinned, children }: {
  readonly tooltipRef: RefObject<HTMLDivElement | null>
  readonly name: string
  readonly pinned: boolean
  readonly children: ReactNode
}) {
  return (
    <div
      ref={tooltipRef}
      data-uat-tooltip={pinned ? 'pinned' : 'hover'}
      // A hover box repeats what the list and the finder give every reader; a held one carries a link.
      {...(pinned ? { role: 'group', 'aria-label': name } : { 'aria-hidden': true })}
      className={cn(
        'absolute left-0 top-0 z-10 w-max min-w-52 max-w-72 rounded-sm border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-md',
        !pinned && 'pointer-events-none',
      )}
    >
      {children}
    </div>
  )
}
