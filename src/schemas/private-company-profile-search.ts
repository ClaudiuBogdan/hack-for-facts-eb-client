import { z } from 'zod'
import { isAnafSecondaryLinksEnabled } from '@/config/env'
import { lazySchema, type LazyOutput } from '@/lib/route-contract'

/**
 * `/companies/$cui`'s URL contract: the profile's choices. Apart from
 * `private-company.ts` (which re-exports it) so that the route file, which every
 * page loads, carries only this; and lazy, so nothing is built until the route
 * is matched (docs/route-contracts.md).
 */

/**
 * The business figures' names (`measureLabel`): turnover, net result and
 * people, and all of them together. Not a URL key: the band shows one combined
 * chart (owner's choice), so `masura` left the profile's search.
 */
export const COMPANY_FINANCIAL_MEASURES = ['toate', 'cifra-de-afaceri', 'profit', 'salariati'] as const
export type CompanyFinancialMeasure = (typeof COMPANY_FINANCIAL_MEASURES)[number]

/** Which SEAP records say who pays and what for: contracts or direct purchases. */
export const COMPANY_PAYMENT_GRAINS = ['contracte', 'achizitii-directe'] as const
export type CompanyPaymentGrain = (typeof COMPANY_PAYMENT_GRAINS)[number]

/**
 * The profile's choices, each in the URL so a view can be shared. A value the
 * page does not know is dropped rather than failing the route, so an old link
 * (`?tab=financials`, `?masura=profit`) still opens the page; the route then
 * redirects an unreadable `plati` out of the address (`droppedSearchKeys`).
 *
 * - `plati`: contracts or direct purchases (unset: whichever the company has,
 *   contracts first). Any value makes a view-state variant (D1, noindex).
 */
export const privateCompanySearchSchema = lazySchema(
  () => {
    const choices = z.object({
      listaAnaf: z.string().date().optional().catch(undefined),
      plati: z.enum(COMPANY_PAYMENT_GRAINS).optional().catch(undefined),
    })
    // Without the feature its key is an unknown one, as before: no redirect, no noindex, not in the published contract.
    return isAnafSecondaryLinksEnabled() ? choices : (choices.omit({ listaAnaf: true }) as unknown as typeof choices)
  },
  { dropUnreadableKeys: true },
)

export type PrivateCompanySearchState = LazyOutput<typeof privateCompanySearchSchema>

export function parsePrivateCompanySearch(
  search: Record<string, unknown>,
): PrivateCompanySearchState {
  return privateCompanySearchSchema.parse(search)
}
