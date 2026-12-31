import { describe, expect, it } from 'vitest'
import { explorerSearchOf, parseProcurementHomeSearch } from './procurement-home'

describe('parseProcurementHomeSearch', () => {
  it('reads the sellers’ old choice as the band’s one choice, only where the address makes none itself', () => {
    expect(parseProcurementHomeSearch({ firme: 'directe' }).cine).toBe('directe')
    expect(parseProcurementHomeSearch({ firme: 'directe', cine: 'contracte' }).cine).toBeUndefined()
    expect(parseProcurementHomeSearch({ firme: 'contracte' }).cine).toBeUndefined()
    expect(parseProcurementHomeSearch({ cumparatori: 'directe' }).cine).toBeUndefined()
  })

  it('drops an old link’s dead choices: the router merges the result over the address, so each is returned as undefined', () => {
    const raw = { firme: 'directe', cumparatori: 'contracte', recente: 'directe' }
    const merged = { ...raw, ...parseProcurementHomeSearch(raw) }
    expect(merged).toEqual({ cine: 'directe', firme: undefined, cumparatori: undefined, recente: undefined })
  })

  it('keeps a choice of today and drops a default and an unknown value', () => {
    expect(parseProcurementHomeSearch({ bani: 'directe', mari: 'an', indicator: 'altceva' })).toEqual({ bani: 'directe' })
  })
})

describe('explorerSearchOf', () => {
  it('leaves an old front-door link’s dead choices out of the explorer’s question', () => {
    expect(explorerSearchOf({ view: 'list', lang: 'en', cine: 'directe', firme: 'directe', cumparatori: 'contracte', recente: 'directe' })).toEqual({ view: 'list', lang: 'en' })
    expect(explorerSearchOf({ firme: 'directe' })).toBeNull()
  })
})
