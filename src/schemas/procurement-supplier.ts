import { z } from 'zod'
import { PROCUREMENT_BUYER_GRAINS, type ProcurementBuyerGrain } from './procurement-buyer'

/**
 * A firm's page's URL state (`/procurement/suppliers/$cui`): the year it
 * describes, the sales chart's view (by year, or month by month) and the two band choices, so a page as shown is shareable — as the
 * buyer page's (`procurement-buyer.ts`), whose band choices it shares.
 * Defaults stay out of the URL; a value the page cannot use is dropped on its
 * own rather than failing the route. `year` keeps the name every link to the
 * page already passes.
 */

export type ProcurementSupplierGrain = ProcurementBuyerGrain

/** „Vânzările către stat": year by year (the default, left out of the URL), or month by month. */
export const PROCUREMENT_SUPPLIER_SALES_VIEWS = ['luni'] as const
export type ProcurementSupplierSalesView = 'ani' | (typeof PROCUREMENT_SUPPLIER_SALES_VIEWS)[number]

export interface ProcurementSupplierSearch {
  readonly year?: number
  /** „Vânzările către stat": `luni` for the months grid. */
  readonly timp?: 'luni'
  /** „Ce vinde". */
  readonly ce?: ProcurementSupplierGrain
  /** „Cele mai mari". */
  readonly mari?: ProcurementSupplierGrain
}

const schema = z.object({
  year: z.coerce.number().int().min(2000).max(2100).optional().catch(undefined),
  timp: z.enum(PROCUREMENT_SUPPLIER_SALES_VIEWS).optional().catch(undefined),
  ce: z.enum(PROCUREMENT_BUYER_GRAINS).optional().catch(undefined),
  mari: z.enum(PROCUREMENT_BUYER_GRAINS).optional().catch(undefined),
})

export function parseProcurementSupplierSearch(raw: Record<string, unknown>): ProcurementSupplierSearch {
  const parsed = schema.parse(raw)
  return {
    ...(parsed.year !== undefined ? { year: parsed.year } : {}),
    ...(parsed.timp ? { timp: parsed.timp } : {}),
    ...(parsed.ce ? { ce: parsed.ce } : {}),
    ...(parsed.mari ? { mari: parsed.mari } : {}),
  }
}
