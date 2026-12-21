import { describe, expect, it, vi } from 'vitest'
import { ELECTIONS_MAP_BALLOTS } from '@/schemas/elections-search'
import { hasPowerBreakdown, mapKindOf } from './map-ballots'

// The allow-list without the 2024 local councils: the list alone decides which local ballots the Putere map offers.
vi.mock('@/schemas/elections-search', async original => ({
  ...await original<typeof import('@/schemas/elections-search')>(),
  ELECTIONS_LOCAL_POWER_BALLOTS: ['m2024'],
}))

describe('hasPowerBreakdown', () => {
  it('hides a local ballot missing from the allow-list, and keeps the one on it', () => {
    expect(hasPowerBreakdown('lc2024')).toBe(false)
    expect(hasPowerBreakdown('m2024')).toBe(true)
    expect(hasPowerBreakdown('m2020')).toBe(false)
  })

  it('never hides a ballot that is not a local council or mayor', () => {
    for (const ballot of ELECTIONS_MAP_BALLOTS.filter(key => mapKindOf(key) !== 'lc' && mapKindOf(key) !== 'm')) {
      expect(hasPowerBreakdown(ballot)).toBe(true)
    }
  })
})
