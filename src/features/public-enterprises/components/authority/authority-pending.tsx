import { t } from '@lingui/core/macro'
import { Building2 } from 'lucide-react'

import { RuledFrame } from '@/components/landing-skin/ruled-frame'
import { CompanySectionBarPending } from '@/features/private-companies/components/company-section-bar'
import { HubPending } from '@/features/statistics/components/hub/hub-chrome'
import { cn } from '@/lib/utils'
import { Kicker } from '../enterprise/enterprise-links'

/** A line of text not read yet, in its parent's font and leading. */
function Line({ className }: { readonly className?: string }) {
  return <span className={cn('block h-[0.8em] w-full animate-pulse rounded-sm bg-muted', className)} aria-hidden="true" />
}

/**
 * The portfolio page while its read answers, in the page's own frame: the way
 * back, the name and the sentence as lines with the sources' panel beside
 * them, the pinned bar, the figures' room. The bar names the band every
 * authority has; „Surse" and „Ce fac" join it along the bar, never in its
 * height. It imports no data and none of the page's code, so the route's eager
 * file stays light.
 */
export function AuthorityPortfolioPending() {
  return (
    <div className="relative w-full overflow-x-clip bg-background" aria-busy="true">
      <section className="border-b">
        <RuledFrame className="py-10 sm:py-12 lg:py-14">
          <div className="grid grid-cols-1 items-start gap-10 lg:grid-cols-12 lg:gap-8">
            <div className="min-w-0 lg:col-span-7">
              <Kicker place={null} />
              <div className="mt-4 text-4xl leading-[0.95] sm:text-6xl">
                <Line className="w-3/4" />
              </div>
              <div className="mt-5 max-w-[60ch] space-y-3 text-base sm:text-lg">
                <Line />
                <Line className="w-2/3" />
              </div>
              <span className="sr-only">{t`Se încarcă întreprinderile autorității.`}</span>
            </div>
            <div className="min-w-0 lg:col-span-5">
              <HubPending rows={4} />
            </div>
          </div>
        </RuledFrame>
      </section>
      <CompanySectionBarPending name={<Line className="w-40" />} sections={[{ id: 'intreprinderi', label: t`Întreprinderile`, icon: Building2 }]} />
      <section className="border-b bg-muted/20" aria-hidden="true">
        <RuledFrame className="py-8">
          <div className="grid grid-cols-2 gap-6 lg:grid-cols-4" data-pending-figures="">
            {[0, 1, 2, 3].map((key) => (
              <div key={key} className="space-y-3">
                <Line className="h-8 w-2/3" />
                <Line className="w-1/2" />
              </div>
            ))}
          </div>
        </RuledFrame>
      </section>
    </div>
  )
}
