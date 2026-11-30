/**
 * Whether a series filter holds something to show.
 *
 * An object (a period, the exclusions) counts as set and is never turned into text: the chart is read from the
 * address, and the router hands back some of its objects without a prototype, which `String()` cannot convert.
 */
export function hasFilterValue(value: unknown): boolean {
  if (value === undefined || value === null) return false
  if (Array.isArray(value)) return value.length > 0
  if (typeof value === 'object') return true
  return String(value) !== ''
}
