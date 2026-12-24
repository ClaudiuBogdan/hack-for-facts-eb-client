import { z } from 'zod'
import { newestKey } from '@/lib/disclosure-key'
import { graphqlQuery } from '@/lib/graphql/graphql-client'
import { supplierOwnPageOf, type SupplierOwnPage } from '../lib/supplier-own-page'

const SUPPLIER_OWN_PAGE_QUERY = /* GraphQL */ `
  query ProcurementSupplierOwnPage($cui: CUI!) {
    company(cui: $cui) { cui }
    institution: referencePublicEntity(cui: $cui) { cui }
    ngo: ngoOrganizationProfile(cui: $cui) { cui }
  }
`

const held = z.object({ cui: z.string() }).nullable()
const supplierOwnPageSchema = z.object({ company: held, institution: held, ngo: held })

/**
 * Which page the site has about a supplier. Asks only whether each one exists. A read of its own: a field that fails
 * leaves out this link and nothing else.
 */
export async function fetchSupplierOwnPage(cui: string, signal?: AbortSignal): Promise<SupplierOwnPage> {
  // D6: the code was served by the purchase; nothing is sent once a newer publication is seen.
  const raw = await graphqlQuery<unknown>(SUPPLIER_OWN_PAGE_QUERY, { cui }, { operationName: 'ProcurementSupplierOwnPage', signal, disclosureSeen: newestKey() })
  const { company, institution, ngo } = supplierOwnPageSchema.parse(raw)
  return supplierOwnPageOf({ company: company !== null, institution: institution !== null, ngo: ngo !== null })
}
