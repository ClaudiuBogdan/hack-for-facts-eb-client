/**
 * Build the analysis scope input from a page's scope.
 *
 * A pure function (scope in, filter object out) so it is unit-testable
 * without a network: empty selections are dropped (omitted keys = no
 * constraint).
 *
 * The GraphQL contract lives in docs/design/procurement/graphql-api-spec.md;
 * per-grain vocabularies come from docs/procurement-prod-schema-reference.md.
 */

export interface ProcurementScopeFilterInput {
  authorityCui?: string
  supplierCui?: string
  cpvDivision?: string
  /** Canonical 8-digit CPV level codes (group/class/category, 2026-07-24). */
  cpvGroup?: string
  cpvClass?: string
  cpvCategory?: string
  cpvCode?: string
  buyerCounty?: string
  buyerRegion?: string
  /** Served by the ClickHouse analytics backend (dev, 2026-07-22). */
  buyerSiruta?: string
  supplierCounty?: string
  supplierRegion?: string
  /** Supplier registered-office UAT (ClickHouse facts). */
  supplierSiruta?: string
  status?: string
  procedureType?: string
  /** Contract grain only (modifications expose the linked contract's kind). */
  recordKind?: string
  /** framework / calloff / modification are explicit-only populations (v1.1). */
  grain?:
    | 'procedure'
    | 'contract'
    | 'direct_acquisition'
    | 'framework'
    | 'calloff'
    | 'modification'
  from?: string
  to?: string
  year?: number
  /** Row filters — free-text title q + awarded-value bounds (RON). */
  q?: string
  valueMin?: number
  valueMax?: number
}

function trimmedOrUndefined(value: string | undefined): string | undefined {
  const trimmed = value?.trim()
  return trimmed ? trimmed : undefined
}

/** Scope filter for the shared aggregate query (a firm's direct purchases). */
export function buildScopeFilter(scope: {
  authorityCui?: string
  supplierCui?: string
  cpvDivision?: string
  cpvGroup?: string
  cpvClass?: string
  cpvCategory?: string
  cpvCode?: string
  monthFrom?: string
  monthTo?: string
  buyerRegion?: string
  buyerCounty?: string
  buyerSiruta?: string
  supplierCounty?: string
  supplierRegion?: string
  supplierSiruta?: string
  grain?: ProcurementScopeFilterInput['grain']
  /** Single status token — analysis scope has no `in` operator. */
  status?: string
  /** Single record-kind token (contract grain only). */
  recordKind?: string
  q?: string
  valueMin?: number
  valueMax?: number
}): ProcurementScopeFilterInput {
  const filter: ProcurementScopeFilterInput = {}
  const authorityCui = trimmedOrUndefined(scope.authorityCui)
  if (authorityCui) filter.authorityCui = authorityCui
  const supplierCui = trimmedOrUndefined(scope.supplierCui)
  if (supplierCui) filter.supplierCui = supplierCui
  // CPV hierarchy: the FINEST provided level wins; the server enforces
  // at-most-one-level, so exactly one field is ever emitted.
  const cpvCode = trimmedOrUndefined(scope.cpvCode)
  const cpvCategory = trimmedOrUndefined(scope.cpvCategory)
  const cpvClass = trimmedOrUndefined(scope.cpvClass)
  const cpvGroup = trimmedOrUndefined(scope.cpvGroup)
  const cpvDivision = trimmedOrUndefined(scope.cpvDivision)
  if (cpvCode) {
    filter.cpvCode = cpvCode
  } else if (cpvCategory) {
    filter.cpvCategory = cpvCategory
  } else if (cpvClass) {
    filter.cpvClass = cpvClass
  } else if (cpvGroup) {
    filter.cpvGroup = cpvGroup
  } else if (cpvDivision) {
    filter.cpvDivision = cpvDivision
  }
  const monthFrom = trimmedOrUndefined(scope.monthFrom)
  if (monthFrom) filter.from = monthFrom
  const monthTo = trimmedOrUndefined(scope.monthTo)
  if (monthTo) filter.to = monthTo
  const buyerRegion = trimmedOrUndefined(scope.buyerRegion)
  if (buyerRegion) filter.buyerRegion = buyerRegion
  // buyerCounty / buyerSiruta: served natively by the ClickHouse analytics
  // backend (dev, 2026-07-22) — no region approximation.
  const buyerCounty = trimmedOrUndefined(scope.buyerCounty)
  if (buyerCounty) filter.buyerCounty = buyerCounty
  const buyerSiruta = trimmedOrUndefined(scope.buyerSiruta)
  if (buyerSiruta) filter.buyerSiruta = buyerSiruta
  // Supplier geography: served by the ClickHouse analytics backend on the
  // analysis scope, and by the search engine on the record list (2026-07-25)
  // — both resolve it from the same registered-office territory resolution.
  const supplierCounty = trimmedOrUndefined(scope.supplierCounty)
  if (supplierCounty) filter.supplierCounty = supplierCounty
  const supplierRegion = trimmedOrUndefined(scope.supplierRegion)
  if (supplierRegion) filter.supplierRegion = supplierRegion
  const supplierSiruta = trimmedOrUndefined(scope.supplierSiruta)
  if (supplierSiruta) filter.supplierSiruta = supplierSiruta
  if (scope.grain) filter.grain = scope.grain
  const status = trimmedOrUndefined(scope.status)
  if (status) filter.status = status
  const recordKind = trimmedOrUndefined(scope.recordKind)
  if (recordKind) filter.recordKind = recordKind
  // Row filters (2026-07-24): q + value bounds reshape every aggregate figure;
  // the server surfaces matching caveats in the answer envelope. Bounds are
  // normalized to whole bani (server rejects sub-bani decimals) and an
  // inverted range is omitted entirely (mid-edit state; an impossible range
  // must not fail whole analytics views with the named rejection).
  const q = trimmedOrUndefined(scope.q)
  if (q && q.length >= 3) filter.q = q
  const toBaniExact = (value: number | undefined): number | undefined => {
    if (value === undefined || !Number.isFinite(value) || value < 0) return undefined
    return Math.round(value * 100) / 100
  }
  const valueMin = toBaniExact(scope.valueMin)
  const valueMax = toBaniExact(scope.valueMax)
  if (valueMin === undefined || valueMax === undefined || valueMin <= valueMax) {
    if (valueMin !== undefined) filter.valueMin = valueMin
    if (valueMax !== undefined) filter.valueMax = valueMax
  }
  return filter
}
