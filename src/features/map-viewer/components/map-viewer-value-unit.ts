/**
 * A formatted value split into its number and its unit, for a large number with a small unit after it. The formatter
 * puts the unit last (`45,9 mil. RON`, `1.234 loc.`, `12 RON/capita`); a text where it is not last (a currency written
 * first in another language, `%` glued to the number) stays whole, as the number.
 */
export function splitValueUnit(text: string, unit: string | undefined): { readonly number: string; readonly unit: string | undefined } {
  const wanted = unit?.trim()
  if (!wanted || wanted.includes('%')) return { number: text, unit: undefined }
  const trimmed = text.trim()
  if (!trimmed.endsWith(wanted)) return { number: text, unit: undefined }
  const number = trimmed.slice(0, -wanted.length).trim()
  return number ? { number, unit: wanted } : { number: text, unit: undefined }
}
