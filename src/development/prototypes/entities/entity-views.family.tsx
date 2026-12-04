import type { ReactNode } from 'react'

import type { EnterprisesModel, PnrrModel, ReadState } from './entity-views.data'
import { EnterprisesCard } from './entity-views.enterprises'
import { PnrrCard } from './entity-views.pnrr'

/**
 * The main view's „connected to this institution" family (owner, 3 Dec, newest wins): „Instituții subordonate" as
 * today, then „Întreprinderi publice", then „PNRR", one after another in a single column at every width, each the
 * content column's full width. No grid, no pair: they are siblings of the page's other sections and take its own
 * section gap (`space-y-4 sm:space-y-6` on the analysis root).
 *
 * Each card decides alone from its own read (`showEnterprisesCard`, `showPnrrCard`): a card with no data does not
 * appear; a read that failed says so inside its card.
 */
export function ConnectedFamily({
  subordinates,
  enterprises,
  pnrr,
  onOpenEnterprises,
  onOpenPnrr,
}: {
  readonly subordinates: ReactNode
  readonly enterprises: ReadState<EnterprisesModel>
  readonly pnrr: ReadState<PnrrModel>
  readonly onOpenEnterprises: () => void
  readonly onOpenPnrr: () => void
}) {
  return (
    <>
      {subordinates}
      {showEnterprisesCard(enterprises) ? <EnterprisesCard state={enterprises} onOpen={onOpenEnterprises} /> : null}
      {showPnrrCard(pnrr) ? <PnrrCard state={pnrr} onOpen={onOpenPnrr} /> : null}
    </>
  )
}

/**
 * The enterprises card exists when `hasPortfolio(cui)`, known without a read (the server knows it too): it holds its
 * room while the portfolio reads, and says „nu s-a putut citi acum" if the read fails.
 */
export const showEnterprisesCard = (state: ReadState<unknown>) => state.kind !== 'none'

/**
 * Whether the institution is a PNRR beneficiary is known only from the read. Read: the card. None: no card. Failed:
 * the card, saying it was not read (not knowing is never „none"). Still reading: no card yet; it appears once the
 * read names the institution (in production the server can make that read, so the card is in the first HTML).
 */
export const showPnrrCard = (state: ReadState<unknown>) => state.kind === 'ready' || state.kind === 'error'
