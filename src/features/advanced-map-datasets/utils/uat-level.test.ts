import { describe, expect, it } from 'vitest'
import { uatLevelLabel } from './uat-level'

describe('uatLevelLabel', () => {
  it('says nothing for a commune, the kind most UATs are', () => {
    expect(uatLevelLabel('Comuna')).toBeNull()
    expect(uatLevelLabel('Comună')).toBeNull()
    expect(uatLevelLabel(null)).toBeNull()
    expect(uatLevelLabel(undefined)).toBeNull()
    expect(uatLevelLabel('  ')).toBeNull()
  })

  it('names the other kinds in words, never the directory’s raw text', () => {
    expect(uatLevelLabel('Oras')).toBe('Town')
    expect(uatLevelLabel('Municipiu resedinta de judet')).toBe('County seat')
    expect(uatLevelLabel('Municipiu, altul decat resedinta de judet')).toBe('Municipality')
    expect(uatLevelLabel('Sectoarele municipiului Bucuresti')).toBe('Sector')
  })

  it('keeps a kind it does not know as the directory writes it', () => {
    expect(uatLevelLabel(' Altceva ')).toBe('Altceva')
  })
})
