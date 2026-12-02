import { graphqlQuery } from '@/lib/graphql/graphql-client'
import type { ProfilePeriod } from '../lib/profile-period'
import type { ProcedureMix } from '../lib/supplier-model'
import { buyerBreakdownSchema, procurementBuyerQuery, type BuyerField } from './graphql/procurement-buyer-queries'

/**
 * A firm's contract awards of a period by procedure type, as the analysis
 * counts them: one breakdown on the contract grain, read in the browser only,
 * beside the awards (`procurement-supplier-awards.ts`) — the server render
 * carries nothing of a firm's contract awards (PROC-KB0Z step 1). It asks for
 * contract awards alone (`recordKind`): framework agreements are a population
 * apart, so its total can be under the award list's.
 */

/** The analysis' „contracte" population (`POPULATIONS.contracte`): awards of a contract, never a framework agreement's ceiling. */
const CONTRACT_AWARDS = { grain: 'contract', recordKind: 'contract_award' } as const

/** The procedure types listed; the rest are counted together. */
const PROCEDURES_LISTED = 12

export const SUPPLIER_PROCEDURES_OPERATION = 'ProcurementSupplierProcedures'

/** The breakdown's one field, for the profile's own resolved period: its months when it stops at SEAP's cutoff, else its year. */
export function supplierProcedureFields(cui: string, period: Pick<ProfilePeriod, 'from' | 'through' | 'year'>): BuyerField[] {
  const scope = period.through ? { from: period.from, to: period.through } : { year: period.year }
  return [{ alias: 'procedures', kind: 'breakdown', scope: { supplierCui: cui, ...CONTRACT_AWARDS, ...scope }, args: `dimension: procedureType, topN: ${PROCEDURES_LISTED}, rankBy: count`, withVerdict: true }]
}

export function mapSupplierProcedures(raw: unknown): ProcedureMix {
  const block = buyerBreakdownSchema.parse(raw ?? [])[0]
  const buckets = block?.buckets ?? []
  const rows = buckets.flatMap((bucket) => (bucket.kind === 'top' && bucket.key && (bucket.recordCount ?? 0) > 0 ? [{ key: bucket.key, count: bucket.recordCount ?? 0 }] : []))
  const unlisted = buckets.filter((bucket) => bucket.kind !== 'top').reduce((sum, bucket) => sum + (bucket.recordCount ?? 0), 0)
  // An abstained answer's empty buckets are no answer: unknown, never „none".
  return { served: block !== undefined && block.meta?.answerability !== 'abstained', rows, unlisted, total: rows.reduce((sum, row) => sum + row.count, 0) + unlisted }
}

export async function fetchSupplierProcedures(cui: string, period: Pick<ProfilePeriod, 'from' | 'through' | 'year'>, signal?: AbortSignal): Promise<ProcedureMix> {
  const fields = supplierProcedureFields(cui, period)
  const variables = Object.fromEntries(fields.map((field) => [field.alias, field.scope]))
  const raw = await graphqlQuery<Readonly<Record<string, unknown>>>(procurementBuyerQuery(SUPPLIER_PROCEDURES_OPERATION, fields, false), variables, { operationName: SUPPLIER_PROCEDURES_OPERATION, signal })
  return mapSupplierProcedures(raw.procedures)
}
