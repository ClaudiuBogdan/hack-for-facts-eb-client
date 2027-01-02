import { describe, expect, it } from 'vitest'
import { holdsValidCnp, isValidCnp, maskValidCnps } from './cnp'

// Codes that pass the checks but are no one's: born 1 January 2099 (owner, 1 Dec 2026). And ones that do not pass.
const VALID = '5990101401234'
const VALID_2 = '5990101400187'

describe('isValidCnp: the API rule (server src/common/privacy/cnp.ts, mask version 1)', () => {
  it('accepts 13 digits with a sex digit, a month, a day and the checksum', () => {
    expect(isValidCnp(VALID)).toBe(true)
    expect(isValidCnp(VALID_2)).toBe(true)
  })

  it('refuses a wrong checksum, an impossible date, a leading 0 and any other length', () => {
    expect(isValidCnp('5990101400180')).toBe(false)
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
    expect(holdsValidCnp('/companies/160796?ref=59%3901014%301234')).toBe(true)
    // An escape of anything else is still a boundary: `%3A` is a colon.
    expect(holdsValidCnp(`599010%3A1401234`)).toBe(false)
  })

  it('reads an escape as one boundary, however it is written', () => {
    // County 99 does not exist: no one's code either. It starts with the two digits an escape is made of.
    const third = [...'0123456789'].map((digit) => `250010199001${digit}`).find(isValidCnp) ?? ''
    for (const code of [VALID, VALID_2, third])
      for (const before of ['%20', '%2520', '%252520', '%25252520', '%25', '%2525', '%', 'a%2509', '%C3%A9%2520', '7%2520'])
        expect(maskValidCnps(`${before}${code} b`, '_')).toBe(`${before}_ b`)
    expect(holdsValidCnp(`%25252525252F%2520${VALID}4`)).toBe(false)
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
    expect(maskValidCnps(`a%35${VALID.slice(1)}b`, '_')).toBe('a_b')
  })
})
