import { expect, it } from 'vitest'
import { copyrightYears } from './footer-copyright'

it('starts the copyright in 2025, the trademark year, and runs to the current year with an en dash', () => {
  expect(copyrightYears(2025)).toBe('2025')
  expect(copyrightYears(2026)).toBe('2025–2026')
  expect(copyrightYears(2031)).toBe('2025–2031')
})
