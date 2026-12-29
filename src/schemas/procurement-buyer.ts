import { z } from 'zod'

/**
 * A buyer page's URL state (`/procurement/institutions/$cui`): the year it
 * describes and its bands' choices, so a page as shown is shareable.
 * Defaults stay out of the URL; a value the page cannot use is dropped on its
 * own rather than failing the route. `year` keeps the name every link to the
 * page already passes.
 */

/** Which population a band of the supplier's page counts. */
export const PROCUREMENT_BUYER_GRAINS = ['directe', 'contracte'] as const

export type ProcurementBuyerGrain = (typeof PROCUREMENT_BUYER_GRAINS)[number]

/** A profile page's contracts, by notice: newest first by default, or largest first. */
export const PROCUREMENT_PROFILE_AWARD_ORDERS = ['noi', 'valoare'] as const

export type ProcurementProfileAwardOrder = (typeof PROCUREMENT_PROFILE_AWARD_ORDERS)[number]

/** A list of contract awards with pages (a winner's list): newest first by default, oldest first, largest first. */
export const PROCUREMENT_BUYER_AWARD_ORDERS = ['noi', 'vechi', 'valoare'] as const

export type ProcurementBuyerAwardOrder = (typeof PROCUREMENT_BUYER_AWARD_ORDERS)[number]

/** The furthest page a list may reach: the API lists to row 10,000, twenty a page. */
export const PROCUREMENT_BUYER_AWARD_MAX_PAGE = 500

/** „Achizițiile, an de an": the years (the default) or every month since 2019. */
export const PROCUREMENT_BUYER_TIME_VIEWS = ['ani', 'luni'] as const

export type ProcurementBuyerTimeView = (typeof PROCUREMENT_BUYER_TIME_VIEWS)[number]

export interface ProcurementBuyerSearch {
  readonly year?: number
  /** „Achizițiile, an de an": by month; the years are the default. */
  readonly timp?: ProcurementBuyerTimeView
  /** „Contractele": their order. */
  readonly ordine?: ProcurementProfileAwardOrder
  /** Old links' choices the page no longer has: always dropped. */
  readonly mari?: undefined
  readonly ce?: undefined
  readonly pagina?: undefined
}

const schema = z.object({
  year: z.coerce.number().int().min(2000).max(2100).optional().catch(undefined),
  timp: z.enum(PROCUREMENT_BUYER_TIME_VIEWS).optional().catch(undefined),
  ordine: z.enum(PROCUREMENT_PROFILE_AWARD_ORDERS).optional().catch(undefined),
})

/**
 * Every key is returned, a dropped one as undefined: the router merges this
 * result over the search it was given, so a key left out would keep the
 * unusable value.
 */
export function parseProcurementBuyerSearch(raw: Record<string, unknown>): ProcurementBuyerSearch {
  const parsed = schema.parse(raw)
  return {
    year: parsed.year,
    timp: parsed.timp && parsed.timp !== 'ani' ? parsed.timp : undefined,
    // The default stays out of the URL: newest first.
    ordine: parsed.ordine && parsed.ordine !== 'noi' ? parsed.ordine : undefined,
    mari: undefined,
    ce: undefined,
    pagina: undefined,
  }
}
