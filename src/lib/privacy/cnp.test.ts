import { describe, expect, it } from 'vitest'
import { holdsValidCnp, isValidCnp, maskValidCnps } from './cnp'

// Synthetic codes that pass the checks (the server's own test values), and ones that do not.
const VALID = '1800101401237'
const VALID_2 = '1800101400181'

describe('isValidCnp: the API rule (server src/common/privacy/cnp.ts, mask version 1)', () => {
  it('accepts 13 digits with a sex digit, a month, a day and the checksum', () => {
    expect(isValidCnp(VALID)).toBe(true)
    expect(isValidCnp(VALID_2)).toBe(true)
  })

  it('refuses a wrong checksum, an impossible date, a leading 0 and any other length', () => {
    expect(isValidCnp('1800101400180')).toBe(false)
    expect(isValidCnp('1234567890123')).toBe(false)
    expect(isValidCnp(`0${VALID.slice(1)}`)).toBe(false)
    expect(isValidCnp(VALID.slice(0, 12))).toBe(false)
    expect(isValidCnp(`${VALID}4`)).toBe(false)
  })
})

describe('holdsValidCnp: a valid CNP standing alone as a run of digits in text', () => {
  it('finds one in a path, a query and after an encoded character', () => {
    expect(holdsValidCnp(`/companies/${VALID}`)).toBe(true)
    expect(holdsValidCnp(`/companies/160796?ref=${VALID}`)).toBe(true)
    expect(holdsValidCnp(`ion%20${VALID}`)).toBe(true)
    expect(holdsValidCnp(`%2F${VALID}%2F`)).toBe(true)
  })

  it('reads an encoded digit (%30–%39) as the digit: a CNP spelled in escapes is still one', () => {
    const encoded = [...VALID].map((digit) => `%3${digit}`).join('')
    expect(holdsValidCnp(`/companies/${encoded}`)).toBe(true)
    expect(holdsValidCnp('/companies/160796?ref=18%3001014%301237')).toBe(true)
    // An escape of anything else is still a boundary: `%3A` is a colon.
    expect(holdsValidCnp(`180010%3A1401237`)).toBe(false)
  })

  it('ignores a run that only contains one, and 13 digits that are no CNP', () => {
    expect(holdsValidCnp(`2${VALID}`)).toBe(false)
    expect(holdsValidCnp('/companies/1234567890123')).toBe(false)
    expect(holdsValidCnp('/companies/160796')).toBe(false)
  })
})

describe('maskValidCnps', () => {
  it('replaces each valid CNP and leaves the rest as it was', () => {
    expect(maskValidCnps(`a%20${VALID}b ${VALID_2}, 1234567890123`, '_')).toBe('a%20_b _, 1234567890123')
  })

  it('masks the whole span of an encoded CNP, escapes included', () => {
    expect(maskValidCnps(`a%31${VALID.slice(1)}b`, '_')).toBe('a_b')
  })
})
