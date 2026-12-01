import { describe, expect, it } from 'vitest'
import { parseProcurementSupplierSearch } from './procurement-supplier'

/** A firm's page's URL state: the year, the sales chart's view and the two band choices. */
describe('parseProcurementSupplierSearch', () => {
  it('keeps the year, the months view and the band choices', () => {
    expect(parseProcurementSupplierSearch({ year: '2024', timp: 'luni', ce: 'contracte', mari: 'directe' })).toEqual({ year: 2024, timp: 'luni', ce: 'contracte', mari: 'directe' })
  })

  it('leaves the default view out, and drops a value the page cannot use rather than fail the route', () => {
    expect(parseProcurementSupplierSearch({ timp: 'ani' })).toEqual({})
    expect(parseProcurementSupplierSearch({ timp: 'saptamani', year: 'x', ce: 'tot' })).toEqual({})
    expect(parseProcurementSupplierSearch({ timp: 7, mari: 'contracte' })).toEqual({ mari: 'contracte' })
  })
})
