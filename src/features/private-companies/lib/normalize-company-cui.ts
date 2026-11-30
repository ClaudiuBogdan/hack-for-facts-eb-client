/**
 * The digits a company is addressed by, or null for what cannot be a CUI.
 *
 * `RO`/`ro`, spaces and leading zeros are other spellings of the same code
 * (the route 301s them to the digits). A CUI has at most ten digits: a longer
 * value, such as a 13-digit personal code (CNP), is never a company and is
 * refused before any read, so no title or log repeats it.
 */
export function canonicalCompanyCui(raw: string): string | null {
  const compact = raw.replace(/\s+/gu, '').replace(/^ro/iu, '')
  if (!/^\d{1,10}$/u.test(compact)) return null
  const digits = compact.replace(/^0+/u, '')
  return digits === '' ? null : digits
}

/**
 * Normalizes a company CUI for URLs and API requests.
 */
export function normalizeCompanyCui(value: string): string | null {
  return canonicalCompanyCui(value)
}
