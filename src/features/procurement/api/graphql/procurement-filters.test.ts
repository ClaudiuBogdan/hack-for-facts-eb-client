import { describe, expect, it } from 'vitest'
import { buildScopeFilter } from './procurement-filters'

describe('buildScopeFilter', () => {
  it('prefers exact cpvCode over division and drops empties', () => {
    expect(
      buildScopeFilter({ cpvCode: '45453000', cpvDivision: '45' }),
    ).toEqual({ cpvCode: '45453000' })
    expect(buildScopeFilter({ supplierCui: ' 123 ', authorityCui: '' })).toEqual(
      { supplierCui: '123' },
    )
  })

  it('includes single status when provided', () => {
    expect(buildScopeFilter({ status: 'cancelled', grain: 'contract' })).toEqual(
      { status: 'cancelled', grain: 'contract' },
    )
  })

  it('passes calendar-month bounds to the analysis scope', () => {
    expect(
      buildScopeFilter({ monthFrom: '2024-05', monthTo: '2024-06' }),
    ).toEqual({ from: '2024-05', to: '2024-06' })
  })

  it('sends the finest CPV level only, exact code winning over every level', () => {
    expect(buildScopeFilter({ cpvGroup: '45200000' })).toEqual({ cpvGroup: '45200000' })
    expect(buildScopeFilter({ cpvGroup: '45200000', cpvClass: '45230000' })).toEqual({ cpvClass: '45230000' })
    expect(buildScopeFilter({ cpvCode: '45233140', cpvClass: '45230000', cpvDivision: '45' })).toEqual({ cpvCode: '45233140' })
  })

  it('omits a free-text term below the minimum length, and forwards a longer one trimmed', () => {
    for (const q of ['s', 'sp', '  ab  ']) expect(buildScopeFilter({ q })).toEqual({})
    expect(buildScopeFilter({ q: 'spi' })).toEqual({ q: 'spi' })
    expect(buildScopeFilter({ q: '  spital  ' })).toEqual({ q: 'spital' })
  })
})
