import { describe, expect, it } from 'vitest'
import { parseProcurementBuyerSearch } from './procurement-buyer'

/** A buyer page's URL state: the contracts' order beside the year and the months view. */
describe('parseProcurementBuyerSearch', () => {
  it('returns a dropped key as undefined, so that merged over the URL it clears the unusable value', () => {
    const raw = { ordine: 'oricare', pagina: '501', year: 'x' }
    expect({ ...raw, ...parseProcurementBuyerSearch(raw) }).toMatchObject({ ordine: undefined, pagina: undefined, year: undefined })
  })

  it('keeps an order, and leaves its default out', () => {
    expect(parseProcurementBuyerSearch({ year: '2024', ordine: 'valoare' })).toEqual({ year: 2024, ordine: 'valoare' })
    expect(parseProcurementBuyerSearch({ ordine: 'noi' })).toEqual({})
    expect(parseProcurementBuyerSearch({ ordine: 'pret' })).toEqual({})
  })

  it('keeps the months view and leaves the years, its default, out', () => {
    expect(parseProcurementBuyerSearch({ timp: 'luni' })).toEqual({ timp: 'luni' })
    expect(parseProcurementBuyerSearch({ timp: 'ani' })).toEqual({})
    expect(parseProcurementBuyerSearch({ timp: 'zile' })).toEqual({})
  })

  it('clears an old link’s choices the page no longer has: a list’s page, the oldest first, and two bands’ populations', () => {
    const raw = { mari: 'contracte', ce: 'contracte', pagina: '3', ordine: 'vechi', year: '2024' }
    const parsed = parseProcurementBuyerSearch(raw)
    for (const key of ['mari', 'ce', 'pagina', 'ordine']) expect(parsed).toHaveProperty(key, undefined)
    expect({ ...raw, ...parsed }).toEqual({ year: 2024 })
  })
})
