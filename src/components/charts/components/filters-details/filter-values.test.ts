import { describe, expect, it } from 'vitest'
import { hasFilterValue } from './filter-values'

describe('hasFilterValue', () => {
  it('treats missing values and empty lists and texts as not set', () => {
    expect(hasFilterValue(undefined)).toBe(false)
    expect(hasFilterValue(null)).toBe(false)
    expect(hasFilterValue([])).toBe(false)
    expect(hasFilterValue('')).toBe(false)
  })

  it('treats texts, numbers, booleans and filled lists as set', () => {
    expect(hasFilterValue('ch')).toBe(true)
    expect(hasFilterValue(0)).toBe(true)
    expect(hasFilterValue(false)).toBe(true)
    expect(hasFilterValue(['51.01'])).toBe(true)
  })

  it('accepts an object without a prototype, as the router returns after a series changes place', () => {
    const exclusions = Object.assign(Object.create(null) as Record<string, unknown>, { economic_prefixes: ['51.01', '51.02'] })
    expect(() => String(exclusions)).toThrow(TypeError)
    expect(hasFilterValue(exclusions)).toBe(true)
  })
})
