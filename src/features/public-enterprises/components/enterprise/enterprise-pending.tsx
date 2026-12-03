import { t } from '@lingui/core/macro'

import { RuledFrame } from '@/components/landing-skin/ruled-frame'
import { CompanySectionBarPending } from '@/features/private-companies/components/company-section-bar'
import { cn } from '@/lib/utils'
import { Kicker } from './enterprise-links'
import { ENTERPRISE_SECTIONS } from './enterprise-sections'

/** A line of text not read yet, in its parent's font and leading. */
function Line({ className }: { readonly className?: string }) {
  return <span className={cn('block h-[0.8em] w-full animate-pulse rounded-sm bg-muted', className)} aria-hidden="true" />
}

/**
 * The enterprise page while its reads answer, in the page's own frame: the
 * way back, the name and the sentence as lines, the pinned bar, the figures'
 * room. The bar names the bands nearly every enterprise has; „Control" joins
 * it when the page knows an authority, a change along the bar, never in its
 * height. It imports no data and none of the page's code, so the route's
 * eager file stays light.
 */
export function PublicEnterprisePending() {
  const sections = ENTERPRISE_SECTIONS.filter((section) => section.id !== 'control').map((section) => ({ id: section.id, label: section.label(), icon: section.icon }))
  return (
    <div className="relative w-full overflow-x-clip bg-background" aria-busy="true">
      <section className="border-b">
        <RuledFrame className="py-10 sm:py-12 lg:py-14">
          <div className="min-w-0 max-w-4xl">
            <Kicker place={null} />
            <div className="mt-4 text-4xl leading-[0.95] sm:text-6xl">
              <Line className="w-3/4" />
            </div>
            <div className="mt-5 max-w-[60ch] space-y-3 text-base sm:text-lg">
              <Line />
              <Line className="w-2/3" />
            </div>
            <span className="sr-only">{t`Se încarcă întreprinderea.`}</span>
          </div>
        </RuledFrame>
      </section>
      <CompanySectionBarPending name={<Line className="w-40" />} sections={sections} />
      <section className="border-b bg-muted/20" aria-hidden="true">
        <RuledFrame className="grid grid-cols-2 gap-6 py-8 lg:grid-cols-4">
          {[0, 1, 2, 3].map((key) => (
            <div key={key} className="space-y-3">
              <Line className="h-8 w-2/3" />
              <Line className="w-1/2" />
            </div>
          ))}
        </RuledFrame>
      </section>
    </div>
  )
}
