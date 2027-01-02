import { describe, expect, it } from 'vitest'
import { typedLei } from './typed-lei'

describe('typedLei', () => {
  it.each([
    ['1000', 1000],
    ['1.000', 1000],
    ['1 000', 1000],
    ['1\u00a0000\u00a0000', 1_000_000],
    ['1.000.000', 1_000_000],
    ['1000,50', 1000.5],
    ['1.000.000,5', 1_000_000.5],
    ['0', 0],
    ['0,25', 0.25],
    // As an English reader writes them.
    ['1,000', 1000],
    ['1250.50', 1250.5],
    ['1,000,000.50', 1_000_000.5],
  ])('reads %s as %d', (text, value) => {
    expect(typedLei(text)).toBe(value)
  })
  it.each(['', ' ', 'abc', '-5', '1.2.3', '12.34.56', '1,00,000', '1.000,000.50', '1e3', '12 lei', ',50', '1,000,5', '1.000.5', '12 34', '1 00', '0,500', '0.500', '9'.repeat(310)])('reads nothing in „%s"', (text) => {
    expect(typedLei(text)).toBeNull()
  })
})
