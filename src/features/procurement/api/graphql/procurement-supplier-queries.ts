/**
 * GraphQL documents + raw-response Zod schemas for a firm's page
 * (`/procurement/suppliers/$cui`) beyond the analysis reads it shares with the
 * buyer page (`procurement-buyer-queries.ts`): the names. Its contract awards
 * are procurement v3's (`procurement-supplier-award-queries.ts`, PROC-KB0Z
 * step 1); the legacy award rows and their co-winner search are gone.
 */
import { z } from 'zod'

/**
 * The API caps one request at 50 aliases and 500 fields (measured
 * 2026-09-28: past either it answers only errors, in an HTTP 200): forty
 * aliased purchase lists fit with room.
 */
export const SUPPLIER_DAYS_PER_REQUEST = 40

/**
 * One release purchase per institution (`n0`, `n1`, …) by the firm: the
 * release names its buyer as it serves it. Variables: one
 * `ProcurementDaPurchaseFilter` per alias, the firm's and the institution's
 * codes (PROC-001: the legacy list is retired).
 */
export function supplierDirectNamesQuery(count: number): string {
  const aliases = Array.from({ length: count }, (_, index) => `n${index}`)
  const declarations = aliases.map((alias) => `$${alias}: ProcurementDaPurchaseFilter!`).join(', ')
  const body = aliases.map((alias) => `${alias}: procurementDaPurchases(filter: $${alias}, pageSize: 1) { meta { disclosureKey } items { buyer { fiscalCode name } } }`).join('\n  ')
  return `query ProcurementSupplierDirectNames(${declarations}) {\n  ${body}\n}`
}

export const supplierDirectNameSchema = z.object({
  items: z.array(z.object({ buyer: z.object({ fiscalCode: z.string().nullable(), name: z.string().nullable() }).nullable() })),
})

/** The spine's labels for the page's institutions (and the firm), positional. Variables: `cuis`. */
export const SUPPLIER_NAMES_QUERY = `query ProcurementSupplierNames($cuis: [String!]!) {
  labels: organizationLabels(cuis: $cuis) { cui canonicalName status }
}`
