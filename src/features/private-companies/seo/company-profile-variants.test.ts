import { describe, expect, it } from 'vitest'
import { isCompanyProfileStateVariant } from './company-profile-variants'

describe('isCompanyProfileStateVariant (D1)', () => {
  it('makes the payments view a variant', () => {
    expect(isCompanyProfileStateVariant({ plati: 'contracte' })).toBe(true)
    expect(isCompanyProfileStateVariant({ plati: 'achizitii-directe' })).toBe(true)
  })

  it('keeps a dated ANAF view out of the index', () => {
    expect(isCompanyProfileStateVariant({ listaAnaf: '2024-07-01' })).toBe(true)
  })

  it('keeps the bare profile indexed', () => {
    expect(isCompanyProfileStateVariant({})).toBe(false)
    expect(isCompanyProfileStateVariant({ plati: undefined })).toBe(false)
  })
})
