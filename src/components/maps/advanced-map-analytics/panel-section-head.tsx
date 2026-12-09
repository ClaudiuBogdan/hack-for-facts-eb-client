import type { ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'
import { cn } from '@/lib/utils'

/**
 * One section of the map editor's panel (R13, Task 12): the head is one collapse button (chevron, the name, a count chip
 * hidden at 0) and the section's „+”; the body is hidden while the section is collapsed.
 */
export function PanelSection({
  id,
  title,
  count,
  collapsed,
  onToggle,
  add,
  children,
}: Readonly<{ id: string; title: string; count: number; collapsed: boolean; onToggle: () => void; add?: ReactNode; children: ReactNode }>) {
  const bodyId = `map-panel-${id}`
  const headId = `${bodyId}-head`
  return (
    <section aria-labelledby={headId} className="border-b border-border/60 py-3 last:border-b-0">
      <div className="flex items-center gap-1">
        <h2 id={headId} className="min-w-0 flex-1">
          <button
            type="button"
            aria-expanded={!collapsed}
            aria-controls={bodyId}
            onClick={onToggle}
            className="-ml-2 inline-flex min-h-11 items-center gap-2 rounded-md px-2 text-sm font-semibold hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:min-h-9"
          >
            <ChevronDown className={cn('size-4 text-muted-foreground transition-transform', collapsed && '-rotate-90')} aria-hidden="true" />
            {title}
            {count > 0 ? (
              <span data-testid="panel-section-count" className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-muted px-1.5 text-xs font-medium text-muted-foreground">
                {count}
              </span>
            ) : null}
          </button>
        </h2>
        {add}
      </div>
      <div id={bodyId} hidden={collapsed} className="pt-1 pb-1">
        {children}
      </div>
    </section>
  )
}

/** An empty section: one muted sentence and, for the author, the link-button that fills it. */
export function EmptyLine({ children, action, onAction }: Readonly<{ children: ReactNode; action?: string; onAction?: () => void }>) {
  return (
    <p className="text-sm text-muted-foreground">
      {children}
      {action && onAction ? (
        <>
          {' '}
          <button
            type="button"
            onClick={onAction}
            className="inline-flex min-h-11 items-center rounded-sm text-foreground underline underline-offset-4 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:min-h-0"
          >
            {action}
          </button>
        </>
      ) : null}
    </p>
  )
}
