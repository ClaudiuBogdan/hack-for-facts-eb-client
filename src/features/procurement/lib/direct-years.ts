/**
 * The first year of direct purchases on every page (owner, 25 December 2026): the release tells a purchase from a
 * refused offer in 2018 as in the years after, and its sums compare. Its numbers do not (`holdsOldPortal`).
 */
export const DIRECT_COMPARABLE_FROM = 2018

/**
 * The last year SEAP's data holds whole: direct purchases and contract awards, both through December. Set by hand, never
 * from the calendar, and moved together with the API's constant of the same name (`page-cutoff.ts`). The year after it is
 * an incomplete year, also once the calendar has ended it. See docs/issues/PROC-009.
 */
export const SEAP_WHOLE_YEAR = 2025

/**
 * Whether a span of months (`2018-01`) or years (`2018`) holds January to March 2018. SEAP's old portal recorded each
 * product as a purchase of its own until then: a number of purchases there is about twice a later one, a sum is not.
 */
export function holdsOldPortal(from: string, to: string): boolean {
  return from.slice(0, 7) <= '2018-03' && (to.length === 4 ? `${to}-12` : to) >= '2018-01'
}
