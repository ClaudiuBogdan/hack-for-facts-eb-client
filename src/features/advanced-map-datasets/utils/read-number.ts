import { MapDecimal, readMapDecimal } from '@/lib/map-series/decimal'

/**
 * How a typed or pasted value is read (lead's decision 5, 8 Dec 2026). Romanian first:
 *
 * - „,” is the decimal mark: „12,5” → 12,5. At most one.
 * - „.” is a thousands separator when every dot is followed by exactly three digits and the part before the first dot
 *   is a group of one to three digits that is not 0: „1.234” → 1234, „1.234.567” → 1234567, „1.234,5” → 1234,5.
 * - Otherwise a single dot is the decimal mark, so an English decimal still works: „12.5” → 12,5, „0.125” → 0,125.
 *   „1234.567” is read as a decimal too (its first group has four digits, so it is not a grouped number).
 * - Spaces (also no-break and thin spaces) are thousands separators and are dropped: „1 234,5” → 1234,5.
 * - A sign may lead: „-3”, „+3”, „−3” (the typographic minus; the other dash forms read as it). Nothing else: no
 *   exponent, no unit, no trailing mark.
 *
 * Returns what was understood, three ways: the number, the text the field shows once it is left (Romanian decimal
 * comma, no grouping, the digits as typed: nothing is rounded), and the text sent to the API (decimal point). `null`
 * when the text is not a number; an empty field is `null` too (callers treat empty as "no value", not as an error).
 */

export interface ReadNumber {
  readonly value: number
  /** „1234,5”: shown in the field after blur, so the author sees what was understood. */
  readonly display: string
  /** „1234.5”: the decimal string the API receives (no float round trip). */
  readonly api: string
}

const SPACES = /[\s\u00a0\u202f\u2009]/g
/** Minus and dash forms met in Romanian text (−, ‐, ‑, ‒, –, —, ﹣, －): each is a minus sign in a number. */
const MINUSES = /[\u2212\u2010\u2011\u2012\u2013\u2014\ufe63\uff0d]/g
const GROUPED = /^[1-9]\d{0,2}(\.\d{3})+$/
const PLAIN = /^\d+$/

/** A number's text with its spaces dropped and any minus or dash form as „-”: read so by every check, once. */
export function normalizeNumberText(text: string): string {
  return text.replace(SPACES, '').replace(MINUSES, '-')
}

export function readNumber({ text }: { readonly text: string }): ReadNumber | null {
  let rest = normalizeNumberText(text)
  if (rest === '') return null

  let negative = false
  if (/^[-+]/.test(rest)) {
    negative = rest[0] !== '+'
    rest = rest.slice(1)
  }

  const commas = rest.split(',')
  if (commas.length > 2) return null
  const [whole, fraction] = commas

  let integerDigits: string
  let fractionDigits: string

  if (fraction !== undefined) {
    // „1.234,5”, „12,5”, „,5”: the comma is the decimal mark, so dots before it can only group thousands.
    if (!PLAIN.test(fraction)) return null
    if (whole === '') integerDigits = '0'
    else if (PLAIN.test(whole)) integerDigits = whole
    else if (GROUPED.test(whole)) integerDigits = whole.replace(/\./g, '')
    else return null
    fractionDigits = fraction
  } else if (PLAIN.test(whole)) {
    integerDigits = whole
    fractionDigits = ''
  } else if (GROUPED.test(whole)) {
    // „1.234”, „1.234.567”: grouped thousands.
    integerDigits = whole.replace(/\./g, '')
    fractionDigits = ''
  } else {
    // One dot as a decimal mark: „12.5”, „0.125”, „1234.567”, „.5”.
    const match = /^(\d*)\.(\d+)$/.exec(whole)
    if (!match) return null
    integerDigits = match[1] === '' ? '0' : match[1]
    fractionDigits = match[2]
  }

  const integer = integerDigits.replace(/^0+(?=\d)/, '')
  const isZero = /^0$/.test(integer) && /^0*$/.test(fractionDigits)
  const sign = negative && !isZero ? '-' : ''
  const api = `${sign}${integer}${fractionDigits ? `.${fractionDigits}` : ''}`
  const value = Number(api)
  if (!Number.isFinite(value)) return null
  return { value, display: api.replace('.', ','), api }
}

/** The text a field shows once it is left: what was understood, or the text as typed when it is not a number. */
export function tidyValue(raw: string): string {
  return readNumber({ text: raw })?.display ?? raw.trim()
}

/** A filled field whose text is not a number (an empty field is not an error: it is "no value"). */
export function isInvalidValue(raw: string | undefined): boolean {
  return raw !== undefined && raw.trim() !== '' && readNumber({ text: raw }) === null
}

/**
 * A value as the API stores it (a dot-decimal string: „1.234” is one point two three four) in the form a field shows
 * („1,234”). Never read through `readNumber`, which would take „1.234” for grouped thousands. Empty for no value; text
 * that is not a decimal comes back as it is.
 */
export function apiNumberToDisplay(api: string | null | undefined): string {
  const text = (api ?? '').trim()
  if (text === '') return ''
  return readMapDecimal(text) === undefined ? text : new MapDecimal(text).toFixed().replace('.', ',')
}

/**
 * A spreadsheet's numeric cell (already a number, never text to read) in the form a field shows. Rounded to 15
 * significant digits, which a double holds exactly, so a formula's float noise goes (0.1 + 0.2 → „0,3”).
 */
export function numberCellToDisplay(value: number): string {
  return Number.isFinite(value) ? new MapDecimal(value).toSignificantDigits(15).toFixed().replace('.', ',') : String(value)
}

/** What a field shows, as the API receives it; `null` when the text is not a number (or is empty). */
export function displayToApi(display: string): string | null {
  return readNumber({ text: display })?.api ?? null
}
