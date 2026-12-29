import type { ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { IndicatorToggle } from '@/components/landing-skin/indicator-toggle'
import { HubLoadError } from '@/features/statistics/components/hub/hub-chrome'
import { cn } from '@/lib/utils'
import type { ProcurementHomeMoney } from '@/schemas/procurement-home'
import type { AnalyticsUrlSearch } from '../../lib/analytics-model'
import { SHOW_MORE_CLASS } from './home-chrome'

/** What the front door's bands share: a read as a band sees it, its place while it loads, and the choice of money. */

export interface ReadState<T> {
  readonly data: T | undefined
  readonly isError: boolean
  readonly retry: () => void
}

/** A read's place: the answer, its failure with a retry, or its shape while it loads. */
export function Slot<T>({ state, pending, children }: { readonly state: ReadState<T>; readonly pending: ReactNode; readonly children: (data: T) => ReactNode }) {
  if (state.data !== undefined) return <>{children(state.data)}</>
  if (state.isError) return <HubLoadError onRetry={state.retry} />
  return <>{pending}</>
}

export function ChartPending({ className }: { readonly className?: string }) {
  return <div className={cn('animate-pulse bg-muted', className)} aria-hidden="true" />
}

export function AnalyticsLink({ search, children }: { readonly search: AnalyticsUrlSearch; readonly children: ReactNode }) {
  return (
    <Link to="/procurement/analytics" search={search} className={cn(SHOW_MORE_CLASS, 'mt-2')}>
      {children}
    </Link>
  )
}

/** Which of the two moneys a band is about. */
export function MoneyToggle({ value, onChange }: { readonly value: ProcurementHomeMoney; readonly onChange: (value: ProcurementHomeMoney) => void }) {
  return (
    <div className="sm:w-fit">
      <IndicatorToggle
        label={t`Banii din`}
        options={[
          { key: 'contracte', label: t`Contracte` },
          { key: 'directe', label: t`Achiziții directe` },
        ]}
        value={value}
        onChange={onChange}
      />
    </div>
  )
}
