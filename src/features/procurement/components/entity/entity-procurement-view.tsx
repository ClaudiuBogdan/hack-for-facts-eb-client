import { Trans } from '@lingui/react/macro'
import { HubLoadError, HubPending } from '@/features/statistics/components/hub/hub-chrome'
import { TooltipProvider } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import { useProcurementBuyer } from '../../hooks/use-procurement-buyer'
import { hasAnyRecord, isEmptyYear, type BuyerProfile } from '../../lib/buyer-model'
import { AwardsCard, DoorsCard, EmptyPeriodCard, FiguresCard, WhoCard, YearsCard } from './entity-procurement-cards'
import { CARD_CLASS } from './entity-procurement-parts'

/**
 * The entity page's procurement view (`/entities/$cui?view=contracts`): a
 * summary in the entity page's own column and cards — the period's figures,
 * the years, the first suppliers, the newest contract awards — and the doors
 * into the institution's procurement page and the analysis.
 *
 * It follows the entity page's year (owner, 1 December 2026, variant A): a
 * quarter or a month picked on the budget views shows that period's year, and
 * a year bar changes the page's year. Two reads, both the institution page's
 * own hooks, in the browser only: the buyer profile and the first page of its
 * contract awards. Nothing pages here.
 */

export interface EntityProcurementViewProps {
  readonly profile: BuyerProfile
  /** Another year is on its way; the one shown stays, dimmed and inert, until it lands. */
  readonly busy: boolean
  /** A year bar picked: the entity page's year. */
  readonly onYear: (year: number) => void
}

export function EntityProcurementView({ profile, busy, onYear }: EntityProcurementViewProps) {
  if (!hasAnyRecord(profile)) {
    return (
      <section className={CARD_CLASS} aria-labelledby="entity-procurement-none-title" data-card="nimic">
        <h2 id="entity-procurement-none-title" className="text-lg font-semibold tracking-tight text-foreground">
          <Trans>Nicio achiziție publicată</Trans>
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          <Trans>SEAP nu are achiziții directe sau contracte cu acest cod fiscal drept cumpărător din {profile.firstYear} încoace.</Trans>
        </p>
      </section>
    )
  }
  const empty = isEmptyYear(profile)
  return (
    <TooltipProvider delayDuration={0} disableHoverableContent>
      {/* The previous year stays, dimmed and inert, until the year asked lands: no door or bar of it can be followed meanwhile. */}
      <div aria-busy={busy} inert={busy} className={cn('space-y-4 transition-opacity duration-300 motion-reduce:transition-none sm:space-y-6', busy && 'opacity-50')}>
        {empty ? <EmptyPeriodCard profile={profile} /> : <FiguresCard profile={profile} />}
        <YearsCard profile={profile} onYear={onYear} />
        {empty ? null : <WhoCard profile={profile} />}
        {empty ? null : <AwardsCard profile={profile} />}
        <DoorsCard profile={profile} />
      </div>
    </TooltipProvider>
  )
}

export function EntityProcurementPending() {
  return (
    <div className="space-y-4 sm:space-y-6" aria-busy="true">
      <div className={CARD_CLASS}>
        <HubPending rows={4} />
      </div>
      <div className={CARD_CLASS}>
        <HubPending rows={6} />
      </div>
    </div>
  )
}

/** The view for an institution on the entity page's year, passed as it is: the head and the view always name the same year. */
export function EntityProcurement({ cui, year, onYear }: { readonly cui: string; readonly year: number; readonly onYear: (year: number) => void }) {
  const query = useProcurementBuyer(cui, year)
  if (query.data) return <EntityProcurementView profile={query.data} busy={query.isPlaceholderData} onYear={onYear} />
  if (query.isError) {
    return (
      <div className={CARD_CLASS}>
        <HubLoadError onRetry={() => void query.refetch()} />
      </div>
    )
  }
  return <EntityProcurementPending />
}
