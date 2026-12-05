import { describe, expect, it } from 'vitest'

import { cleanGroupName, groupPath, MAX_GROUP_MEMBERS, MAX_GROUP_NAME_LENGTH, parseGroupCuis } from './group-address'

describe('parseGroupCuis', () => {
  it('canonicalises, dedupes and sorts the codes as numbers', () => {
    expect(parseGroupCuis('4505359-4267117-4267117-RO4204038')).toEqual({ cuis: ['4204038', '4267117', '4505359'], rejected: [], isCanonical: false })
  })

  it('knows a canonical address', () => {
    expect(parseGroupCuis('4204038-4267117').isCanonical).toBe(true)
  })

  it('names the parts that are no CUI and ignores empty parts', () => {
    const parsed = parseGroupCuis('4267117-abc--12x')
    expect(parsed.cuis).toEqual(['4267117'])
    expect(parsed.rejected).toEqual(['abc', '12x'])
  })

  it('names a rejected part once', () => {
    expect(parseGroupCuis('abc-4267117-abc').rejected).toEqual(['abc'])
  })

  it('reads no codes from an empty address', () => {
    expect(parseGroupCuis('').cuis).toEqual([])
    expect(parseGroupCuis('---').cuis).toEqual([])
  })

  it('returns every code, past the page cap', () => {
    const raw = Array.from({ length: 101 }, (_, index) => String(4_000_000 + index)).join('-')
    expect(parseGroupCuis(raw).cuis).toHaveLength(101)
  })
})

describe('groupPath', () => {
  it('joins the codes with dashes under /entities/group/', () => {
    expect(groupPath(['4204038', '4267117'])).toBe('/entities/group/4204038-4267117')
  })
})

describe('cleanGroupName', () => {
  it('trims and collapses whitespace', () => {
    expect(cleanGroupName('  București   cu\nsectoare ')).toBe('București cu sectoare')
  })

  it('cuts a long name', () => {
    expect(cleanGroupName('x'.repeat(300))).toHaveLength(MAX_GROUP_NAME_LENGTH)
  })

  it('gives no name for a value that is not text or is empty', () => {
    expect(cleanGroupName(12)).toBeNull()
    expect(cleanGroupName('   ')).toBeNull()
  })

  it('drops C1 controls and bidirectional overrides and isolates', () => {
    expect(cleanGroupName('Zona\u0085Cluj')).toBe('Zona Cluj')
    expect(cleanGroupName('Sector\u202E 1')).toBe('Sector 1')
    expect(cleanGroupName('\u2066Iași\u2069 \u202ANord\u202C')).toBe('Iași Nord')
  })

  it('keeps Romanian diacritics and punctuation', () => {
    const name = 'Țara Bârsei, Ștefănești și Brașov: „primării" (2024) — 7/7 · 100%!'
    expect(cleanGroupName(name)).toBe(name)
  })

  it('keeps markup as text', () => {
    expect(cleanGroupName('<b>x</b>')).toBe('<b>x</b>')
  })
})

describe('limits', () => {
  it('holds the owner’s values', () => {
    expect(MAX_GROUP_MEMBERS).toBe(100)
    expect(MAX_GROUP_NAME_LENGTH).toBe(80)
  })
})
