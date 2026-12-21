import { describe, expect, it } from 'vitest'
import {
  convertPnrrValue,
  PNRR_ESTIMATED_RON_PER_UNIT,
} from './formatting'

describe('PNRR estimated currency conversion', () => {
  it('converts the unrounded national figures at the MIPE display rate', () => {
    expect(convertPnrrValue(20_106_860_700, 'RON', 'EUR')).toBe(100_534_303_500)
    expect(convertPnrrValue(13_274_906_265, 'RON', 'EUR')).toBe(66_374_531_325)
    expect(convertPnrrValue(16_117_396_968.77, 'RON', 'EUR')).toBeCloseTo(80_586_984_843.85)
    expect(convertPnrrValue(444, 'USD', 'EUR')).toBeCloseTo(500)
    expect(convertPnrrValue(16_117_396_968.77, 'EUR', 'EUR')).toBe(16_117_396_968.77)
  })

  it('preserves source RON values', () => {
    expect(convertPnrrValue(500, 'RON')).toBe(500)
  })

  it('converts source RON to EUR using the fixed estimate', () => {
    expect(PNRR_ESTIMATED_RON_PER_UNIT.EUR).toBe(5)
    expect(convertPnrrValue(500, 'EUR')).toBe(100)
  })

  it('converts source RON to USD using the fixed estimate', () => {
    expect(PNRR_ESTIMATED_RON_PER_UNIT.USD).toBe(4.44)
    expect(convertPnrrValue(444, 'USD')).toBeCloseTo(100)
  })
})
