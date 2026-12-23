import { afterEach, describe, expect, it, vi } from 'vitest'
import { isAnafSecondaryLinksEnabled } from '@/config/env'
import { isCompanyProfileStateVariant } from './company-profile-variants'

describe('isCompanyProfileStateVariant (D1)', () => {
  afterEach(() => void vi.mocked(isAnafSecondaryLinksEnabled).mockReturnValue(false))

  it('makes the payments view a variant', () => {
    expect(isCompanyProfileStateVariant({ plati: 'contracte' })).toBe(true)
    expect(isCompanyProfileStateVariant({ plati: 'achizitii-directe' })).toBe(true)
  })

  it('keeps a dated ANAF view out of the index only while the feature is on', () => {
    expect(isCompanyProfileStateVariant({ listaAnaf: '2024-07-01' })).toBe(false)
    vi.mocked(isAnafSecondaryLinksEnabled).mockReturnValue(true)
    expect(isCompanyProfileStateVariant({ listaAnaf: '2024-07-01' })).toBe(true)
  })

  it('keeps the bare profile indexed', () => {
    expect(isCompanyProfileStateVariant({})).toBe(false)
    expect(isCompanyProfileStateVariant({ plati: undefined })).toBe(false)
  })
})
