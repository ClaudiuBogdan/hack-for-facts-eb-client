import type { DpParty } from './direct-purchase-model'

/** The site's page about a supplier: a company, a public institution, a registered association or foundation, or `none`. */
export type SupplierOwnPage = 'company' | 'institution' | 'ngo' | 'none'

/** A code as the associations' read takes it: any other spelling fails the whole read. */
const CODE = /^[1-9]\d{1,9}$/u

/** The first page that exists. A body on several lists keeps its company page. */
export function supplierOwnPageOf(exists: { readonly company: boolean; readonly institution: boolean; readonly ngo: boolean }): SupplierOwnPage {
  if (exists.company) return 'company'
  if (exists.institution) return 'institution'
  if (exists.ngo) return 'ngo'
  return 'none'
}

/** The code to look the supplier's page up by; null for one never linked (D6, PROC-KR9T), whose code goes into no further read. */
export function supplierOwnPageCodeOf(supplier: DpParty): string | null {
  if (supplier.withheld || supplier.unlinked || !supplier.cui) return null
  return CODE.test(supplier.cui) ? supplier.cui : null
}
