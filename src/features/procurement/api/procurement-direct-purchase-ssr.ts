import { withDeadline } from '@/lib/ssr/deadline-signal'
import { contextInputOf, type DirectPurchase, type DpContext } from '../lib/direct-purchase-model'
import { PURCHASE_RECORDS_IN_SEARCH } from '../lib/purchase-records-search'
import { DaReleaseOffError, fetchLegacyPurchase, fetchPurchaseForPage, isReleaseId, resolveLegacyLink, type LegacyLink } from './procurement-da-release-api'
import { fetchDirectPurchaseContext } from './procurement-direct-purchase-api'
import { fetchSupplierOwnPage } from './procurement-supplier-own-page'
import { supplierOwnPageCodeOf, type SupplierOwnPage } from '../lib/supplier-own-page'

/**
 * A direct purchase page's server reads, for the route loader only.
 *
 * The purchase is two requests one after the other, then the supplier's own
 * page. The context, four more requests, is the browser's to ask, near its
 * band. Only while purchase pages are open to search (PROC-007) is it read
 * here too: their rule judges the purchases around by it. Nothing is kept in
 * the server process (D6, root 19 November 2026): the API is the one enforcer,
 * and the only windows are the CDN's ten minutes and the open-tab bound (design
 * §24.4). The context and the supplier's page are looked up by the code the
 * purchase read just served. Each read has its own deadline. A read past its
 * deadline fails as a read; the page reads it again in the browser and the
 * render goes out `no-store` (a failed supplier's page leaves out one link, and
 * the render counts as whole).
 */

const SSR_DEADLINE_MS = 6_000

/** The supplier's own page is one link: it holds the render no longer than this. */
const SUPPLIER_OWN_PAGE_DEADLINE_MS = 2_000

const deadline = () => withDeadline(undefined, SSR_DEADLINE_MS)

export interface ProcurementDirectPurchaseServerRead {
  readonly id: string
  /** `null`: SEAP has no such record. Absent: the read failed, and the browser reads it again. */
  readonly purchase?: DirectPurchase | null
  /** `null`: the purchase has none to read (no CUI for a side, no date, before 2018). Absent: left to the browser, or the read failed. */
  readonly context?: DpContext | null
  /** Absent: the supplier is never linked, or the read failed (the browser then reads it). */
  readonly supplierOwnPage?: SupplierOwnPage
  /** A release id while the API does not serve the release: not available yet, which is neither a record nor a failed read. */
  readonly releaseOff?: true
}

export function resolveLegacyLinkForSsr(id: string): Promise<LegacyLink> {
  if (isReleaseId(id)) return Promise.resolve({ kind: 'legacy' })
  return resolveLegacyLink(id, deadline()).catch((): LegacyLink => ({ kind: 'failed' }))
}

/**
 * The purchase, then its supplier's own page (and its context, while the pages
 * are in search); a failed one is left out and the purchase stands. A legacy id is read here only once its
 * link resolved to the legacy page (the route redirects a release one, and
 * reads nothing for a failed one): it is not resolved again.
 */
export async function readProcurementDirectPurchaseForSsr(id: string): Promise<ProcurementDirectPurchaseServerRead> {
  let purchase: DirectPurchase | null
  try {
    purchase = await (isReleaseId(id) ? fetchPurchaseForPage(id, deadline()) : fetchLegacyPurchase(id, deadline()))
  } catch (error) {
    if (error instanceof DaReleaseOffError) return { id, releaseOff: true }
    return { id }
  }
  if (!purchase) return { id, purchase }
  const input = contextInputOf(purchase)
  // Its own condition: a purchase with no context to read (no date, before 2018) can still have a supplier to link.
  const code = supplierOwnPageCodeOf(purchase.supplier)
  const [context, supplierOwnPage] = await Promise.all([
    input === null ? null : PURCHASE_RECORDS_IN_SEARCH ? fetchDirectPurchaseContext(input, purchase, deadline()).catch(() => undefined) : undefined,
    code ? fetchSupplierOwnPage(code, withDeadline(undefined, SUPPLIER_OWN_PAGE_DEADLINE_MS)).catch(() => undefined) : undefined,
  ])
  return { id, purchase, ...(context !== undefined ? { context } : {}), ...(supplierOwnPage ? { supplierOwnPage } : {}) }
}
