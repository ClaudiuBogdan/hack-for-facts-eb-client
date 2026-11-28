import type { SupplierProfile } from './supplier-model'

/**
 * A direct purchase in any year counted since 2019. Its own module, apart from `supplier-model.ts`: the supplier route's
 * head and headers use it, and the model reaches the private-company profile, which the route tree keeps out of the
 * start-up graph (`src/routes/-route-tree-weight.test.ts`). Type imports only.
 */
export function soldDirectly(profile: Pick<SupplierProfile, 'directYears'>): boolean {
  return profile.directYears.some((point) => (point.count ?? 0) > 0)
}
