import { z } from 'zod'
import { PROCUREMENT_PROFILE_AWARD_ORDERS, type ProcurementProfileAwardOrder } from './procurement-buyer'

/**
 * A firm's page's URL state (`/procurement/suppliers/$cui`): the year it
 * describes, the sales chart's view (by year, or month by month) and its
 * contracts' order, so a page as shown is shareable — as the institution
 * page's (`procurement-buyer.ts`). Defaults stay out of the URL; a value the
 * page cannot use is dropped on its own rather than failing the route. `year`
 * keeps the name every link to the page already passes.
 */

/** „Vânzările către stat": year by year (the default, left out of the URL), or month by month. */
export const PROCUREMENT_SUPPLIER_SALES_VIEWS = ['luni'] as const
export type ProcurementSupplierSalesView = 'ani' | (typeof PROCUREMENT_SUPPLIER_SALES_VIEWS)[number]

export interface ProcurementSupplierSearch {
  readonly year?: number
  /** „Vânzările către stat": `luni` for the months grid. */
  readonly timp?: 'luni'
  /** „Contractele": their order. */
  readonly ordine?: ProcurementProfileAwardOrder
  /** Old links' choices the page no longer has: always dropped. */
  readonly ce?: undefined
  readonly mari?: undefined
}

const schema = z.object({
  year: z.coerce.number().int().min(2000).max(2100).optional().catch(undefined),
  timp: z.enum(PROCUREMENT_SUPPLIER_SALES_VIEWS).optional().catch(undefined),
  ordine: z.enum(PROCUREMENT_PROFILE_AWARD_ORDERS).optional().catch(undefined),
})

/** Every key is returned, a dropped one as undefined: the router merges this result over the search it was given (see `procurement-buyer.ts`). */
export function parseProcurementSupplierSearch(raw: Record<string, unknown>): ProcurementSupplierSearch {
  const parsed = schema.parse(raw)
  return { year: parsed.year, timp: parsed.timp, ordine: parsed.ordine === 'noi' ? undefined : parsed.ordine, ce: undefined, mari: undefined }
}
