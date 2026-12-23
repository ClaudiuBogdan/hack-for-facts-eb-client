import { describe, expect, it } from 'vitest'

import type { GroupIdentity } from '../api/group-queries'
import { placeOfIdentity, placeOfNode, placeText } from './institution-place'

describe('placeText', () => {
  it.each([
    [true, 'MUNICIPIUL CLUJ-NAPOCA', 'CLUJ', 'Primărie · Jud. Cluj'],
    [false, 'MUNICIPIUL CLUJ-NAPOCA', 'CLUJ', 'Cluj-Napoca · Jud. Cluj'],
    [false, 'JUDETUL CLUJ', 'CLUJ', 'Jud. Cluj'],
    [false, 'ORAȘ TÂRGU NEAMȚ', 'NEAMȚ', 'Târgu Neamț · Jud. Neamț'],
    [true, 'SECTORUL 5', 'MUNICIPIUL BUCUREȘTI', 'Primărie · București'],
    [false, 'SECTORUL 5', 'MUNICIPIUL BUCUREȘTI', 'Sectorul 5 · București'],
    [false, null, 'CLUJ', 'Jud. Cluj'],
    [false, null, null, null],
    // Only București is not said twice: „Jud. Iași" alone would be a county-wide institution's.
    [false, 'MUNICIPIUL BUCUREȘTI', 'MUNICIPIUL BUCUREȘTI', 'București'],
    [false, 'BUCURESTI', 'BUCURESTI', 'București'],
    // Without a county nothing else would say it.
    [false, 'MUNICIPIUL BUCUREȘTI', null, 'București'],
    [false, 'MUNICIPIUL IAȘI', 'IAȘI', 'Iași · Jud. Iași'],
    [false, 'JUDETUL IAȘI', 'IAȘI', 'Jud. Iași'],
    // The shared search spells its counties in other ways, and may know none.
    [false, 'COMUNA APAHIDA', 'Județul Cluj', 'Apahida · Jud. Cluj'],
    [true, 'APAHIDA', null, 'Primărie'],
  ])('isUat %s, „%s", „%s": „%s"', (isUat, locality, county, text) => {
    expect(placeText({ isUat, locality, county })).toBe(text)
  })
})

describe('the place of an institution', () => {
  it('is read from a search result, whose place may be missing', () => {
    expect(placeOfNode({ cui: '1', name: 'A', is_uat: true, uat: { name: 'APAHIDA', county_name: 'CLUJ' } })).toEqual({ isUat: true, locality: 'APAHIDA', county: 'CLUJ' })
    expect(placeOfNode({ cui: '1', name: 'A', is_uat: null, uat: null })).toEqual({ isUat: false, locality: null, county: null })
  })

  it('is read from the public list', () => {
    const identity: GroupIdentity = { cui: '1', name: 'A', isUat: true, category: null, territorialSirutaCode: null, localityName: 'APAHIDA', countyName: 'CLUJ' }
    expect(placeOfIdentity(identity)).toEqual({ isUat: true, locality: 'APAHIDA', county: 'CLUJ' })
    expect(placeOfIdentity({ ...identity, isUat: null, localityName: null, countyName: null })).toEqual({ isUat: false, locality: null, county: null })
  })
})
