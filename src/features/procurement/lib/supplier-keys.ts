import type { PeriodChoice } from './profile-period'

/**
 * A firm's page's query keys, in a module of their own: the route's eager
 * code (its `head`) reads the cache by them without pulling in the page's
 * reads.
 */
export const procurementSupplierKeys = {
  all: ['procurement', 'supplier'] as const,
  /** Every period's profile of one firm: the route head names the firm from any of them. */
  profiles: (cui: string) => [...procurementSupplierKeys.all, 'profile', cui] as const,
  profile: (cui: string, choice: PeriodChoice) => [...procurementSupplierKeys.profiles(cui), choice] as const,
  direct: (cui: string, choice: PeriodChoice, limit: number) => [...procurementSupplierKeys.all, 'direct', cui, choice, limit] as const,
  /** The firm's contract awards for a period (browser only, PROC-KB0Z step 1). */
  awards: (cui: string, from: string, to: string, years: string) => [...procurementSupplierKeys.all, 'awards', cui, from, to, years] as const,
  /** The firm's contract awards of a period by procedure type (browser only, as the awards). */
  procedures: (cui: string, from: string, through: string) => [...procurementSupplierKeys.all, 'procedures', cui, from, through] as const,
  /** The firm's contract-award money for a window. */
  awardTotals: (cui: string, from: string, to: string) => [...procurementSupplierKeys.all, 'award-totals', cui, from, to] as const,
}
