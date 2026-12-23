import { i18n } from '@lingui/core'
import { describe, expect, it } from 'vitest'
import type { ElectionPlace } from '@/schemas/elections-catalog'
import { contest } from '../../test/catalog-fixtures'
import { countyOf, dayTitle, placeTitle, placeTitleOfKey } from './contest-words'

const uat = (name: string, countyName: string | null, countyCode: string | null): ElectionPlace => ({ placeKey: 'uat:1', placeType: 'uat', sirutaCode: '1', countyCode, name, countyName })
const title = (place: ElectionPlace) => placeTitle(i18n, contest({ jurisdiction: place }))

describe('a contest’s place', () => {
  it('tells two localities of one name apart by their county, and leaves a municipality alone', () => {
    expect(title(uat('VICTORIA', 'BRĂILA', 'BR'))).toBe('Victoria (Brăila)')
    expect(title(uat('VICTORIA', 'IAȘI', 'IS'))).toBe('Victoria (Iași)')
    expect(title(uat('MUNICIPIUL CLUJ-NAPOCA', 'CLUJ', 'CJ'))).toBe('Municipiul Cluj-Napoca')
  })

  it('puts a sector in București, never in a county, and says nothing twice of the Capital itself', () => {
    const sector = uat('SECTORUL 3', 'MUNICIPIUL BUCUREȘTI', 'B')
    expect(title(sector)).toBe('Sectorul 3')
    expect(countyOf(sector)).toBe('București')
    expect(countyOf(uat('MUNICIPIUL BUCUREȘTI', 'MUNICIPIUL BUCUREȘTI', 'B'))).toBeNull()
    expect(countyOf(uat('VICTORIA', 'IAȘI', 'IS'))).toBe('județul Iași')
    expect(countyOf(uat('VICTORIA', null, null))).toBeNull()
  })

  it('names a chosen county from the address alone, and no locality', () => {
    expect(placeTitleOfKey(i18n, 'county:CJ')).toBe('Județul Cluj')
    expect(placeTitleOfKey(i18n, 'county:B')).toBe('Municipiul București')
    expect(placeTitleOfKey(i18n, 'uat:54975')).toBeNull()
  })
})

describe('a contest’s day in its heading', () => {
  const key = 'ro:presidential:2025:2025-05-18:president:national'
  it('is the year only for a general vote', () => {
    expect(dayTitle(i18n, key, 'general')).toEqual({ text: '2025', isDate: false })
    for (const kind of ['runoff', 'mixed', 'repeat', undefined, null]) expect(dayTitle(i18n, key, kind).isDate).toBe(true)
    // Still read: most votes are general, so the heading does not change under the reader's eyes for them.
    expect(dayTitle(i18n, key, undefined, true)).toEqual({ text: '2025', isDate: false })
    expect(dayTitle(i18n, key, 'runoff', true).isDate).toBe(true)
    expect(dayTitle(i18n, key, undefined).text).not.toBe(dayTitle(i18n, key.replace('05-18', '05-04'), undefined).text)
  })
})
