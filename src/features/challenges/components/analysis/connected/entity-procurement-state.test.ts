import { describe, expect, it, vi } from 'vitest'
import { buyerProfile } from '@/features/procurement/lib/buyer.fixture'
import { procurementState } from './use-entity-procurement'

const read = (over: Partial<Parameters<typeof procurementState>[0]>) => procurementState({ isPending: false, isError: false, isPlaceholderData: false, data: undefined, refetch: vi.fn(), ...over })
const none = { count: 0, valued: 0, value: 0, suppliers: 0 }

describe('procurementState', () => {
  it('is loading while the profile reads, and failed when it could not', () => {
    expect(read({ isPending: true }).kind).toBe('loading')
    expect(read({ isError: true }).kind).toBe('error')
  })

  it('keeps another year’s profile off the card while the page’s year reads: never last year’s figures and links', () => {
    expect(read({ isPlaceholderData: true, data: buyerProfile() }).kind).toBe('loading')
  })

  it('offers no card for a buyer with no purchase at all, or none in the page’s year', () => {
    expect(read({ data: buyerProfile({ direct: none, awards: none, frameworks: 0, directYears: [], awardYears: [] }) }).kind).toBe('none')
    expect(read({ data: buyerProfile({ direct: none, awards: none, frameworks: 0 }) }).kind).toBe('none')
  })

  it('keeps a buyer whose only purchases are this year’s, even when the year is missing from the year series', () => {
    expect(read({ data: buyerProfile({ directYears: [], awardYears: [], frameworks: 0, direct: { count: 1, valued: 1, value: 1_000, suppliers: 1 } }) }).kind).toBe('ready')
  })

  it('is ready with the profile when the year has purchases', () => {
    expect(read({ data: buyerProfile() }).kind).toBe('ready')
  })
})
