import { isAnafSecondaryLinksEnabled } from '@/config/env'
import type { PrivateCompanySearchState } from '@/schemas/private-company-profile-search'

/**
 * Whether the address is a view of the profile rather than the profile itself (owner's D1): any of the page's own
 * keys — the payments view or ANAF list date — makes it `noindex,follow` with no canonical. `lang` and
 * campaign keys are not the page's and never count. Neither does the ANAF date while its feature is off: the router hands
 * the head every key of the address, the ones the page's schema does not know included.
 */
export function isCompanyProfileStateVariant(search: PrivateCompanySearchState): boolean {
  return search.plati !== undefined || (isAnafSecondaryLinksEnabled() && search.listaAnaf !== undefined)
}
