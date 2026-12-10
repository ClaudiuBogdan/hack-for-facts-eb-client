import { t } from '@lingui/core/macro'
import { RuledFrame } from '@/components/landing-skin/ruled-frame'
import { HubLoadError, HubPending } from '@/features/statistics/components/hub/hub-chrome'
import { HubFiguresBand } from '@/features/statistics/components/hub/hub-figures'
import type { ParliamentMainFigures as FiguresRead } from '../hooks/use-parliament-main-figures'
import { useParliamentLocale } from '../hooks/use-parliament-locale'

/**
 * The figures row under the head (owner, 10 Dec 2026, variant b of `main-head`), before the pinned bar, in the hubs'
 * figures band. Pending, failed (with a retry) and nothing-exact-to-print are told apart: a figure that is not exact
 * is left out, never printed as 0; with none to print the row is not drawn.
 */
export function ParliamentMainFigures({ read }: { readonly read: FiguresRead }) {
  const locale = useParliamentLocale()
  if (read.state === 'empty') return null
  return (
    <section className="border-b bg-muted/20" aria-label={t`Cifre-cheie`} data-parliament-figures>
      <RuledFrame>
        {read.state === 'ready' ? (
          <HubFiguresBand facts={read.facts} locale={locale} plain arrow />
        ) : read.state === 'failed' ? (
          <div className="py-6">
            <HubLoadError onRetry={read.retry} />
          </div>
        ) : (
          <div className="py-6" aria-busy="true">
            <p className="sr-only" role="status">
              {t`Se încarcă cifrele Parlamentului…`}
            </p>
            <HubPending rows={3} />
          </div>
        )}
      </RuledFrame>
    </section>
  )
}
