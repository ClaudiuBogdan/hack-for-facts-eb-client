import { describe, expect, it } from 'vitest'
import { crowdPlaces } from './elf-crowd'
import { CONTRACTS_LEI, ELVES, EMPLOYEES, PROFIT, PROFIT_GROWTH_PERCENT, SANTA_CUI, STAFF } from './santa-data'

/** The official check digit of a Romanian fiscal code. */
function hasValidCheckDigit(cui: string) {
  const digits = cui.slice(0, -1).padStart(9, '0')
  const sum = [7, 5, 3, 2, 1, 7, 5, 3, 2].reduce((total, weight, i) => total + weight * Number(digits[i]), 0)
  return ((sum * 10) % 11) % 10 === Number(cui.slice(-1))
}

describe('the invented company', () => {
  it('carries a fiscal code no real company can have', () => {
    expect(hasValidCheckDigit('4267117')).toBe(true)
    expect(hasValidCheckDigit(SANTA_CUI)).toBe(false)
  })

  it('adds up to the figures the film gives', () => {
    expect(EMPLOYEES).toBe(2412)
    expect(STAFF[0].key).toBe('elf')
    expect(CONTRACTS_LEI).toBe(28_268_000)
    expect(PROFIT).toBe(25_122_025)
    expect(PROFIT_GROWTH_PERCENT.toFixed(2)).toBe('24.12')
  })
})

describe('the crowd', () => {
  it.each([
    [320, 330],
    [390, 330],
    [820, 430],
    [1392, 430],
    [2560, 430],
  ])('has a place for every elf at %i × %i, inside the picture', (width, height) => {
    const places = crowdPlaces(ELVES, width, height)
    expect(places).toHaveLength(ELVES)
    expect(places.every(({ x, y }) => x > -10 && x < width + 10 && y > 0 && y <= height + 6)).toBe(true)
    // Drawn in order, so those in front must come last.
    expect(places.every(({ row }, i) => i === 0 || row >= places[i - 1].row)).toBe(true)
  })

  it('is empty until the canvas has a size', () => {
    expect(crowdPlaces(ELVES, 0, 0)).toEqual([])
  })
})
