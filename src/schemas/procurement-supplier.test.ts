import { describe, expect, it } from 'vitest'
import { parseProcurementSupplierSearch } from './procurement-supplier'

/** A firm's page's URL state: the year, the months view and its contracts' order. */
describe('parseProcurementSupplierSearch', () => {
  it('keeps the year, the months view and the contracts’ order', () => {
    expect(parseProcurementSupplierSearch({ year: '2024', timp: 'luni', ordine: 'valoare' })).toEqual({ year: 2024, timp: 'luni', ordine: 'valoare' })
  })

  it('leaves the defaults out, and drops a value the page cannot use rather than fail the route', () => {
    expect(parseProcurementSupplierSearch({ timp: 'ani', ordine: 'noi' })).toEqual({})
    expect(parseProcurementSupplierSearch({ year: 'x', timp: 'zile', ordine: 'pret' })).toEqual({})
  })

  it('clears an old link’s two band choices, which the page no longer has', () => {
    const raw = { ce: 'contracte', mari: 'directe', year: '2024' }
    const parsed = parseProcurementSupplierSearch(raw)
    for (const key of ['ce', 'mari']) expect(parsed).toHaveProperty(key, undefined)
    // Merged over the address, as the router does.
    expect({ ...raw, ...parsed }).toEqual({ year: 2024 })
  })
})
