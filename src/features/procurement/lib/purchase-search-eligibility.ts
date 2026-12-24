import { instantOf, isOlderThanNewest } from '@/lib/disclosure-key'
import type { DirectPurchase, DpContext, DpOther, DpParty } from './direct-purchase-model'
import { PURCHASE_RECORDS_IN_SEARCH } from './purchase-records-search'

/**
 * Whether one direct purchase's page is open to search engines:
 * the one rule its headers and its head both ask. It fails closed: a page is
 * open only when everything below is known and holds, and anything missing,
 * unread or unknown closes it. It judges the server render's own data, never
 * the browser's query cache.
 *
 * The route's entry chunk loads this module: types only from the model.
 */

/** What the rule reads of the route's loader data. */
export interface PurchaseRender {
  readonly id: string
  readonly purchase?: DirectPurchase | null
  readonly context?: DpContext | null
  readonly disclosure?: string | null
  readonly releaseOff?: true
  readonly recordUnread?: true
}

/** The release on and D6 enforced, both under a known publication: `on:<dataAsOf>:d6:<privacyAsOf>` (`disclosureVersion`). Null for any other state. */
function publicationOf(disclosure: string | null | undefined): { readonly dataAsOf: string; readonly privacyAsOf: string } | null {
  const [, dataAsOf, privacyAsOf] = /^on:(.+):d6:(.+)$/u.exec(disclosure ?? '') ?? []
  return dataAsOf && privacyAsOf === dataAsOf && instantOf(dataAsOf) !== null ? { dataAsOf, privacyAsOf } : null
}

/** A party with a code to link and a name of its own: a buyer the API does not name is said by its code, or by a dash. */
function isNamedAndLinked(party: DpParty): boolean {
  return Boolean(party.cui?.trim()) && /\p{L}/u.test(party.name) && !party.withheld && !party.unlinked && !party.listedOnly
}

/** A whole release record, cleared by the API, still listed, that holds nothing back. */
function isClearedPurchase(purchase: DirectPurchase): boolean {
  const { detail, supplier, withheldText } = purchase
  return (
    purchase.searchCleared === true &&
    purchase.listedNow === true &&
    // A legacy record has no release money.
    purchase.money !== null &&
    !purchase.partial &&
    purchase.availability === 'AVAILABLE' &&
    detail !== null &&
    !detail.redacted &&
    !withheldText.title &&
    !withheldText.description &&
    !withheldText.lines &&
    isNamedAndLinked(purchase.authority) &&
    isNamedAndLinked(supplier) &&
    // The release says it of a company only (`releaseSupplierOf`): absent is not a yes.
    supplier.unlinked === false
  )
}

/** The purchase's own row, saying what the purchase says: its clearance is the purchase's. */
function isSelf(other: DpOther, purchase: DirectPurchase): boolean {
  return other.id === purchase.id && other.code === purchase.code && other.title === purchase.title
}

/**
 * Every neighbour shown is cleared, in the purchase's own publication — an
 * empty list too: under another one it may no longer be empty. `null` is a
 * purchase with no context to read, so none is shown; absent, not read.
 */
function areNeighboursCleared(context: DpContext | null | undefined, purchase: DirectPurchase): boolean {
  if (context === null) return true
  if (context === undefined || context.partial || context.searchSnapshot !== true) return false
  return context.others.every((other) => other.searchCleared === true || isSelf(other, purchase))
}

function isCleared(render: PurchaseRender | undefined): boolean {
  if (!render || render.recordUnread || render.releaseOff) return false
  const { purchase } = render
  if (!purchase || purchase.id !== render.id) return false
  const publication = publicationOf(render.disclosure)
  if (!publication || purchase.dataAsOf !== publication.dataAsOf) return false
  // The page drops a seed older than the newest supplier-privacy publication seen (`isSeedCurrent`): its body would be empty.
  if (isOlderThanNewest(publication.privacyAsOf)) return false
  return isClearedPurchase(purchase) && areNeighboursCleared(render.context, purchase)
}

/** Open to search: the switch is on, and this render is cleared. */
export function isPurchaseInSearch(render: PurchaseRender | undefined): boolean {
  return PURCHASE_RECORDS_IN_SEARCH && isCleared(render)
}
