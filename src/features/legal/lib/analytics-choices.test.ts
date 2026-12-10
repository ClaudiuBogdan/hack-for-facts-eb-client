import { describe, expect, it } from 'vitest'
import { felulOptions, foldName, yearsOf } from './analytics-choices'

describe('the filters\' choices', () => {
  it('offers the layer\'s groups, then the weak placements, then the unplaced', () => {
    expect(felulOptions(['rule-making', 'unplaced', 'individual'])).toEqual(['rule-making', 'individual', 'uncertain', 'unplaced'])
  })

  it('offers every year the layer serves, inside the years the API answers', () => {
    expect(yearsOf({ min: 2020, max: 2023 })).toEqual([2020, 2021, 2022, 2023])
    expect(yearsOf({ min: 1700, max: 1802 })).toEqual([1800, 1801, 1802])
    expect(yearsOf({ min: 2026, max: 2025 })).toEqual([])
  })

  it('matches a name with or without its accents', () => {
    expect(foldName('  Ministerul Educației ')).toBe('ministerul educatiei')
    expect(foldName('Ministerul Educației').includes(foldName('educatiei'))).toBe(true)
  })
})
