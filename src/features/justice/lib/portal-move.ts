/**
 * The courts leave portal.just.ro, the source of the cases here, for a new portal (ECRIS V): one appeal court's district
 * after another since 5 November 2026. A court that has moved registers its new cases there alone, so a year from this
 * one on lacks a part of them: it is never whole, never compared with another, and never the year a page opens on.
 *
 * Kept by hand, until the new portal is read. No import here: the snapshot's script reads it too.
 */
export const JUSTICE_INCOMPLETE_FROM = 2026

export function incompleteYear(year: number): boolean {
  return year >= JUSTICE_INCOMPLETE_FROM
}
