import { AuditReportsCard } from './entity-audit-reports-card'
import { useEntityAuditReports } from './use-entity-audit-reports'
import { EnterprisesCard } from './entity-enterprises-card'
import { useEntityEnterprises, useEntityPnrr } from './entity-connected-data'
import { useEntityProcurement } from './use-entity-procurement'
import type { PageLocale } from './entity-connected-format'
import { PnrrCard } from './entity-pnrr-card'
import { ProcurementCard } from './entity-procurement-card'

export type ConnectedView = 'contracts' | 'public-enterprises' | 'pnrr' | 'audit-reports'

/**
 * The cards after „Instituții subordonate": „Achiziții publice" first (owner, 6 Dec), then „Întreprinderi publice", then
 * „PNRR" (owner, 3 Dec), then „Rapoarte de audit", one after another in the page's single column, each its own card, never mixed or side by side.
 * A card appears only once its read has data: none, a failed read or one still reading shows nothing (they sit below
 * the fold, beside the subordinates, which read after the page too). They bring the page's section gap themselves, so
 * no card leaves no gap.
 */
export function EntityConnectedCards({ cui, year, locale, onOpenView }: {
  readonly cui: string
  /** The page's year: the procurement card's period, as the procurement view's. */
  readonly year: number
  readonly locale: PageLocale
  readonly onOpenView: (view: ConnectedView) => void
}) {
  const procurement = useEntityProcurement(cui, year)
  const enterprises = useEntityEnterprises(cui)
  const pnrr = useEntityPnrr(cui)
  const audits = useEntityAuditReports(cui)
  // Settled first, then shown at once: a card that answered first is never pushed down by one inserted above it, and a
  // card's figures don't change height under the reader (the PNRR card waits for its projects too).
  // The audit card is the last one: it holds nothing back and pushes no other card.
  const cards = [procurement, enterprises, pnrr]
  const settled = cards.every(card => card.kind !== 'loading') && !(pnrr.kind === 'ready' && pnrr.data.projects.kind === 'loading')
  if (!settled || ![...cards, audits].some(card => card.kind === 'ready')) return null
  return (
    <div className="mt-4 space-y-4 sm:mt-6 sm:space-y-6">
      {procurement.kind === 'ready' ? <ProcurementCard profile={procurement.data} onOpen={() => onOpenView('contracts')} /> : null}
      {enterprises.kind === 'ready' ? <EnterprisesCard model={enterprises.data} locale={locale} onOpen={() => onOpenView('public-enterprises')} /> : null}
      {pnrr.kind === 'ready' ? <PnrrCard model={pnrr.data} locale={locale} onOpen={() => onOpenView('pnrr')} /> : null}
      {audits.kind === 'ready' ? <AuditReportsCard model={audits.data} locale={locale} onOpen={() => onOpenView('audit-reports')} /> : null}
    </div>
  )
}
