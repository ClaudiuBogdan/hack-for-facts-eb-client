import type { AnalyticsUrlSearch } from './analytics-model'
import { isCaWinnerCode } from './contract-award-identity'
import type { HomeGrain } from './home-model'
import { analyticsLinkOf, type AnalyticsAsk, type LinkPeriod } from './supplier-links'
import { isLinkedSupplierBucket, supplierBucketName, unnamedSupplierLabel } from './withheld-party'

/**
 * The institution page's links into `/procurement/analytics`, each the
 * analytics page's own address for one question (`analyticsLinkOf`: built
 * with `urlSearchOf`, dropped when the population refuses a filter or the
 * address does not read back as the question).
 *
 * Every question carries the institution (`cumparator`). A supplier's code
 * travels only for a supplier the page may link (`linkedSupplierCode`): a
 * company the API names. A masked person, a code shown without a name and a
 * reserved group never reach an address, nor the supplier pages.
 */

export type InstitutionAsk = Omit<AnalyticsAsk, 'cumparator' | 'furnizor' | 'judet'> & {
  /** From `linkedSupplierCode`: null writes no link. */
  readonly furnizor?: string | null
}

export function institutionLinkOf(cui: string, ask: InstitutionAsk, now?: Date): AnalyticsUrlSearch | null {
  return analyticsLinkOf({ ...ask, cumparator: cui }, now)
}

/** A ranking bucket, as the API served it. */
export interface SupplierBucket {
  readonly key: string
  readonly displayKind?: string | null
  readonly displayName?: string | null
}

/**
 * A ranking bucket's code when its row may link to the supplier's pages and into the analysis: the page's own rule
 * for a supplier row (`isLinkedSupplierBucket`; root, 24 November 2026, PROC-KR9T), and a company's fiscal code
 * (`isCaWinnerCode`: never a 13-digit person code).
 */
export function linkedSupplierCode(grain: HomeGrain, bucket: SupplierBucket): string | null {
  return isLinkedSupplierBucket(grain, { key: bucket.key, displayKind: bucket.displayKind ?? null, displayName: bucket.displayName ?? null }) && isCaWinnerCode(bucket.key) ? bucket.key : null
}

/**
 * Every year the institution's contract awards are published for: from the page's first year (the API's floor when
 * earlier than 2019) through `lastYear` (the year in progress, from the profile, so the server and the browser agree).
 */
export function awardYears(firstYear: number, lastYear: number): LinkPeriod {
  return { months: [`${firstYear}-01`, `${lastYear}-12`] }
}

/** A 13-digit code: a person's (CNP), whatever kind the API served it under. */
const PERSON_CODE = /^\d{13}$/u

/** Whether a code is 13 digits: a person's, never kept, printed or linked by the institution page (root's condition). */
export function isPersonCode(code: string | null | undefined): boolean {
  return code != null && PERSON_CODE.test(code.trim())
}

/**
 * A supplier as the page says it: as the API serves its bucket (`supplierBucketName`), except that a 13-digit code is
 * never printed (root's condition): such a bucket is said as an unnamed supplier, whatever name or code came with it.
 */
export function supplierRowName(grain: HomeGrain, bucket: SupplierBucket): string {
  return PERSON_CODE.test(bucket.key.trim()) ? unnamedSupplierLabel(null) : supplierBucketName(grain, { key: bucket.key, displayKind: bucket.displayKind ?? null, displayName: bucket.displayName ?? null })
}

/** A year-by-year seller's label (`daSupplierName`), under the same rule. */
export function sellerName(cui: string, name: (cui: string) => string): string {
  return PERSON_CODE.test(cui.trim()) ? unnamedSupplierLabel(null) : name(cui)
}
