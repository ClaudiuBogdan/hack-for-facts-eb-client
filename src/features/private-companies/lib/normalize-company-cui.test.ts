import { describe, expect, it } from 'vitest'
import { canonicalCompanyCui, normalizeCompanyCui } from './normalize-company-cui'

describe('canonicalCompanyCui', () => {
  it('keeps the digits a company is addressed by', () => {
    expect(canonicalCompanyCui('1590082')).toBe('1590082')
  })

  it('reads RO, surrounding spaces and leading zeros as the same company', () => {
    for (const spelling of ['RO1590082', 'ro1590082', ' 1590082', '1590082 ', '01590082', 'RO01590082']) {
      expect(canonicalCompanyCui(spelling)).toBe('1590082')
    }
  })

  it('rejects more than 10 digits, so a personal code is never read as a company', () => {
    expect(canonicalCompanyCui('12345678901')).toBeNull()
    expect(canonicalCompanyCui('1234567890123')).toBeNull()
    expect(canonicalCompanyCui('RO1234567890123')).toBeNull()
  })

  it('rejects what is not a CUI', () => {
    for (const value of ['abc', '0', '000', '', 'RO', '15900-82']) {
      expect(canonicalCompanyCui(value)).toBeNull()
    }
  })
})

describe('normalizeCompanyCui', () => {
  it('accepts digit-only CUI values', () => {
    expect(normalizeCompanyCui('14399840')).toBe('14399840')
  })

  it('accepts an optional RO prefix', () => {
    expect(normalizeCompanyCui('RO14399840')).toBe('14399840')
    expect(normalizeCompanyCui('ro14399840')).toBe('14399840')
  })

  it('rejects malformed values instead of extracting embedded digits', () => {
    expect(normalizeCompanyCui('company-14399840')).toBeNull()
    expect(normalizeCompanyCui('14399840-extra')).toBeNull()
    expect(normalizeCompanyCui('RO')).toBeNull()
  })

  it('rejects legacy ONRC zero CUI placeholders', () => {
    expect(normalizeCompanyCui('0')).toBeNull()
    expect(normalizeCompanyCui('RO0')).toBeNull()
    expect(normalizeCompanyCui('000')).toBeNull()
  })
})
