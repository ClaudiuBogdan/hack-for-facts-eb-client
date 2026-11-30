/**
 * Whether the API answered a supplier-scoped read for another code than the one asked (PROC-DG0B): a hidden or
 * withheld code is answered served and empty, its `meta.canonicalScope` echo naming `supplierCui=withheld` (or any code
 * but the one asked). An echo naming no supplier, or none, says nothing. On its own, with no import: the supplier page,
 * the company profile and its markdown read it, and none should pull another's modules into its start-up graph.
 */
export function scopeEchoWithholds(echo: string | null | undefined, cui: string): boolean {
  if (!echo) return false
  const echoed = new URLSearchParams(echo).get('supplierCui')
  return echoed !== null && echoed !== cui
}
