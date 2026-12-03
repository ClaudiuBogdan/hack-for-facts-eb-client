/**
 * The place page's addresses, light enough for the eager route graph. The search finds a place by its city hall,
 * whose identifier is a CUI; the place page is addressed by SIRUTA. The repository's table
 * (`src/assets/data/uat-cui-map.csv`, `cui,natcode`) joins them, read where the search's link lands
 * (`/alegeri/loc?cui=`), so the page never carries the table.
 */

/** A SIRUTA the API could hold: digits only. Anything else is no page, never a read. */
export const isSiruta = (value: string) => /^[1-9]\d{0,6}$/u.test(value)

/** A CUI the table could hold: digits only. */
export const isCui = (value: string) => /^\d{2,10}$/u.test(value)

/** The SIRUTA of a city hall's CUI, `null` when the table has none (a county council's row, an unknown CUI). */
export function sirutaOfCui(csv: string, cui: string): string | null {
  for (const line of csv.split('\n').slice(1)) {
    const [rowCui, natcode] = line.trim().split(',')
    if (rowCui === cui && natcode && /^\d+$/u.test(natcode)) return natcode
  }
  return null
}
