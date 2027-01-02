import { describe, expect, it } from 'vitest'
import { isReceiptFlow } from './public-money-display'

describe('public money flow display', () => {
  it('does not treat a PNRR commitment as money received', () => {
    // The PNRR spec forbids summing an obligation with payments.
    expect(isReceiptFlow('pnrr_commitment')).toBe(false)
    expect(isReceiptFlow('pnrr_payment')).toBe(true)
    expect(isReceiptFlow('direct_acquisition')).toBe(true)
  })

  it('treats an unrecognised flow type as a non-receipt rather than assuming', () => {
    expect(isReceiptFlow('some_future_flow')).toBe(false)
  })
})
