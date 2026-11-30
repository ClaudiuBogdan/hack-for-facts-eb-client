import { describe, expect, it } from 'vitest'
import { scopeEchoWithholds } from './scope-echo'

describe('scopeEchoWithholds', () => {
  it('withholds an answer whose scope names another supplier than the one asked, the literal „withheld" included', () => {
    expect(scopeEchoWithholds('grain=direct_acquisition&supplierCui=withheld', '37443961')).toBe(true)
    expect(scopeEchoWithholds('supplierCui=1', '37443961')).toBe(true)
    expect(scopeEchoWithholds('supplierCui=37443961&grain=direct_acquisition', '37443961')).toBe(false)
  })

  it('says nothing for an echo naming no supplier, or none', () => {
    for (const echo of ['grain=direct_acquisition', '', null, undefined]) expect(scopeEchoWithholds(echo, '37443961')).toBe(false)
  })
})
