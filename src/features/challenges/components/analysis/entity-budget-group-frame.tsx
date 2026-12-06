import { useState, type CSSProperties, type ReactNode } from 'react'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'

export function BudgetGroupFrame({ count, title, children }: {
  readonly count: number
  readonly title: string
  readonly children?: ReactNode
}) {
  const [interacting, setInteracting] = useState(false)
  // Heading, separator, padding and total occupy 9rem + 1px. The reservation is a minimum, never a cap: names that
  // wrap on a phone make the list taller, and the page scrolls, never the list. Opening a row or searching drops it.
  return (
    <div
      style={{ '--budget-rows': count } as CSSProperties}
      onClickCapture={() => setInteracting(true)}
      onKeyDownCapture={() => setInteracting(true)}
      className={cn(
        '[--budget-row-height:3.75rem] sm:[--budget-row-height:3.5rem]',
        count ? 'min-h-[calc(9rem+1px+var(--budget-rows)*var(--budget-row-height))]' : 'min-h-[7.5625rem]',
        interacting && 'has-[h3>button[aria-expanded=true]]:min-h-0 has-[input]:min-h-0',
      )}
    >
      {children ?? (
        <section aria-busy="true" data-testid="budget-group-reservation" data-rows={count} className="space-y-4 border-t border-border/50 pt-4">
          <div className="flex h-9 items-center"><h4 className="text-xl font-black tracking-tight">{title}</h4></div>
          {count > 0 ? (
            <div aria-hidden="true" className="divide-y">
              {Array.from({ length: Math.min(count, 24) }, (_, index) => (
                <div key={index} className="flex h-(--budget-row-height) items-center justify-between gap-4">
                  <Skeleton className="h-4 w-2/5" /><Skeleton className="h-4 w-1/4" />
                </div>
              ))}
            </div>
          ) : <Skeleton className="mx-auto h-5 w-2/3" />}
        </section>
      )}
    </div>
  )
}
