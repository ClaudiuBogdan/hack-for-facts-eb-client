import { EnterprisesCard } from './entity-enterprises-card'
import { useEntityEnterprises, useEntityPnrr } from './entity-connected-data'
import type { PageLocale } from './entity-connected-format'
import { PnrrCard } from './entity-pnrr-card'

export type ConnectedView = 'public-enterprises' | 'pnrr'

/**
 * The cards after „Instituții subordonate" (owner, 3 Dec): „Întreprinderi publice", then „PNRR", one after another in
 * the page's single column, each its own card, never mixed or side by side. A card appears only once its read has
 * data: none, a failed read or one still reading shows nothing (they sit below the fold, beside the subordinates,
 * which read after the page too). They bring the page's section gap themselves, so no card leaves no gap.
 */
export function EntityConnectedCards({ cui, locale, onOpenView }: { readonly cui: string; readonly locale: PageLocale; readonly onOpenView: (view: ConnectedView) => void }) {
  const enterprises = useEntityEnterprises(cui)
  const pnrr = useEntityPnrr(cui)
  if (enterprises.kind !== 'ready' && pnrr.kind !== 'ready') return null
  return (
    <div className="mt-4 space-y-4 sm:mt-6 sm:space-y-6">
      {enterprises.kind === 'ready' ? <EnterprisesCard model={enterprises.data} locale={locale} onOpen={() => onOpenView('public-enterprises')} /> : null}
      {pnrr.kind === 'ready' ? <PnrrCard model={pnrr.data} locale={locale} onOpen={() => onOpenView('pnrr')} /> : null}
    </div>
  )
}
