import { describe, expect, it } from 'vitest'
import type { DpParty } from './direct-purchase-model'
import { supplierOwnPageCodeOf, supplierOwnPageOf } from './supplier-own-page'

const NOTHING = { company: false, institution: false, ngo: false }
const supplier = (over: Partial<DpParty> = {}): DpParty => ({ cui: '14837428', name: 'Floraria Iris SRL', identity: null, hasBudget: false, ...over })

describe('supplierOwnPageOf', () => {
  it.each([
    ['a company', { ...NOTHING, company: true }, 'company'],
    ['an institution', { ...NOTHING, institution: true }, 'institution'],
    ['a registered association or foundation', { ...NOTHING, ngo: true }, 'ngo'],
    ['none of these', NOTHING, 'none'],
    ['a company also listed as an institution', { ...NOTHING, company: true, institution: true }, 'company'],
    ['a company also in the associations register', { ...NOTHING, company: true, ngo: true }, 'company'],
    ['an institution also in the associations register', { ...NOTHING, institution: true, ngo: true }, 'institution'],
  ])('%s', (_case, exists, page) => {
    expect(supplierOwnPageOf(exists)).toBe(page)
  })
})

describe('supplierOwnPageCodeOf', () => {
  it('a named supplier: its code', () => {
    expect(supplierOwnPageCodeOf(supplier())).toBe('14837428')
  })

  it.each([
    ['said as plain text', supplier({ unlinked: true })],
    ['withheld, even with a code left on the record', supplier({ withheld: 'natural-person' })],
    ['not indicated', supplier({ cui: null, withheld: 'none' })],
    ['without a code', supplier({ cui: null })],
    ['with a code the API refuses', supplier({ cui: '1234567890123' })],
    ['with a padded code', supplier({ cui: '0014837428' })],
    ['with a foreign code', supplier({ cui: 'DE123456789' })],
  ])('a supplier %s: nothing to look up', (_case, party) => {
    expect(supplierOwnPageCodeOf(party)).toBeNull()
  })
})
