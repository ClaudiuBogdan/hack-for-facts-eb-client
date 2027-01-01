import { describe, expect, it } from 'vitest'
import { formatRon, parseRon } from './formatting'

/**
 * Under test the Lingui double reports locale `en` (see `vitest.config.ts`), so
 * `formatCurrency` formats as `en-US` (`RON 1,171,228`, NBSP before the digits)
 * and `t` returns the source string. Amounts are asserted exactly: a
 * digit-substring check would survive a scaling bug.
 */

/** Intl separates the currency code from the amount with a non-breaking space. */
const NBSP = '\u00A0'

describe('parseRon', () => {
  it('parses a RON decimal string', () => {
    expect(parseRon('1171228.00')).toBe(1171228)
    expect(parseRon('1171228.45')).toBe(1171228.45)
    expect(parseRon('0')).toBe(0)
  })

  it('parses a negative amount (modification deltas are signed)', () => {
    expect(parseRon('-1250.75')).toBe(-1250.75)
  })

  it('returns null for null and undefined rather than coercing to 0', () => {
    expect(parseRon(null)).toBeNull()
    expect(parseRon(undefined)).toBeNull()
  })

  it('returns null for garbage and non-finite tokens', () => {
    expect(parseRon('abc')).toBeNull()
    expect(parseRon('1.171.228,00')).toBeNull()
    expect(parseRon('NaN')).toBeNull()
    expect(parseRon('Infinity')).toBeNull()
    expect(parseRon('-Infinity')).toBeNull()
  })

  it('is documented-quirk tolerant: an empty string coerces to 0', () => {
    // `Number('')` is 0. `decimalStringSchema` rejects '' at the Zod boundary,
    // so this cannot arrive from a parsed response — pinned so a future
    // stricter parse is a deliberate change, not an accident.
    expect(parseRon('')).toBe(0)
  })
})

describe('formatRon', () => {
  it('formats a RON decimal string exactly', () => {
    expect(formatRon('1171228.00')).toBe(`RON${NBSP}1,171,228`)
    expect(formatRon('1234567.85')).toBe(`RON${NBSP}1,234,567.85`)
  })

  it('supports compact notation', () => {
    expect(formatRon('1234567.00', 'compact')).toBe(`RON${NBSP}1.23M`)
  })

  it('returns indisponibil for null and unparseable input', () => {
    expect(formatRon(null)).toBe('indisponibil')
    expect(formatRon(undefined)).toBe('indisponibil')
    expect(formatRon('abc')).toBe('indisponibil')
  })
})
