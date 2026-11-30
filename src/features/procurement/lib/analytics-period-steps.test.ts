import { describe, expect, it } from 'vitest'
import { menuYears, monthPeriod, quarterMonths, samePeriod, stepOf } from './analytics-period-steps'

describe('the analytics period menu’s steps', () => {
  it('turns a quarter into its three months', () => {
    expect(quarterMonths(2026, 1)).toEqual({ from: '2026-01', to: '2026-03' })
    expect(quarterMonths(2025, 4)).toEqual({ from: '2025-10', to: '2025-12' })
  })

  it('turns a month into a run from 1 January, or the month alone', () => {
    expect(monthPeriod('2026-10', true)).toEqual({ kind: 'months', from: '2026-01', to: '2026-10' })
    expect(monthPeriod('2026-10', false)).toEqual({ kind: 'months', from: '2026-10', to: '2026-10' })
  })

  it('opens on the step of the period asked', () => {
    expect(stepOf({ kind: 'recent' }, 2026)).toEqual({ step: 'an', year: 2026, fromJanuary: true })
    expect(stepOf({ kind: 'year', year: 2023 }, 2026)).toEqual({ step: 'an', year: 2023, fromJanuary: true })
    expect(stepOf({ kind: 'months', from: '2025-04', to: '2025-06' }, 2026)).toEqual({ step: 'trimestru', year: 2025, fromJanuary: true })
    expect(stepOf({ kind: 'months', from: '2026-01', to: '2026-03' }, 2026).step).toBe('trimestru')
    expect(stepOf({ kind: 'months', from: '2026-05', to: '2026-05' }, 2026)).toEqual({ step: 'luna', year: 2026, fromJanuary: false })
    expect(stepOf({ kind: 'months', from: '2026-01', to: '2026-08' }, 2026)).toEqual({ step: 'luna', year: 2026, fromJanuary: true })
    // A run of months that is none of these opens on its last month's year.
    expect(stepOf({ kind: 'months', from: '2024-06', to: '2025-05' }, 2026)).toEqual({ step: 'luna', year: 2025, fromJanuary: true })
    expect(stepOf({ kind: 'months', from: '2025-02', to: '2025-04' }, 2026).step).toBe('luna')
  })

  it('offers the years from 2019 through the data’s, and the year asked whatever it is', () => {
    expect(menuYears(2026, { kind: 'recent' })).toEqual([2026, 2025, 2024, 2023, 2022, 2021, 2020, 2019])
    expect(menuYears(2026, { kind: 'year', year: 2016 }).slice(-1)).toEqual([2016])
    expect(menuYears(2026, { kind: 'year', year: 2024 })).toHaveLength(8)
  })

  it('tells the same choice apart from another', () => {
    expect(samePeriod({ kind: 'recent' }, { kind: 'recent' })).toBe(true)
    expect(samePeriod({ kind: 'year', year: 2024 }, { kind: 'year', year: 2025 })).toBe(false)
    expect(samePeriod({ kind: 'months', from: '2026-01', to: '2026-03' }, { kind: 'months', from: '2026-01', to: '2026-03' })).toBe(true)
    expect(samePeriod({ kind: 'months', from: '2026-01', to: '2026-03' }, { kind: 'year', year: 2026 })).toBe(false)
  })
})
