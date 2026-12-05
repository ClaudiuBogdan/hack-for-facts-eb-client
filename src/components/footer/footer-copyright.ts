/** The trademark's first year (owner, 5 Dec 2026). */
const FIRST_YEAR = 2025

/** „2025" in its first year, then „2025–<year>" with an en dash. */
export const copyrightYears = (year: number): string => (year <= FIRST_YEAR ? `${FIRST_YEAR}` : `${FIRST_YEAR}–${year}`)
