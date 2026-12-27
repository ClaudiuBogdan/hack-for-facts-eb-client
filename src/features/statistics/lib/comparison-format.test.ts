import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { comparisonPlaceName } from './comparison-format'

describe('comparisonPlaceName', () => {
  it('sets the legal form INS leads with apart, and writes the capitals in sentence case', () => {
    expect(comparisonPlaceName('MUNICIPIUL CLUJ-NAPOCA')).toEqual({ name: 'Cluj-Napoca', kind: 'municipiu' })
    expect(comparisonPlaceName('ORAȘ BAIA DE ARIEȘ')).toEqual({ name: 'Baia de Arieș', kind: 'oraș' })
    expect(comparisonPlaceName('COMUNA VALEA LUI MIHAI')).toEqual({ name: 'Valea lui Mihai', kind: 'comună' })
  })

  it('keeps a name that already has its own case, and one with no legal form', () => {
    expect(comparisonPlaceName('Municipiul București')).toEqual({ name: 'București', kind: 'municipiu' })
    expect(comparisonPlaceName('Sectorul 1')).toEqual({ name: 'Sectorul 1', kind: null })
    expect(comparisonPlaceName('  SECTORUL   2 ')).toEqual({ name: 'Sectorul 2', kind: null })
  })

  it('writes initials in capitals, with a space before the name, and „cel" small', () => {
    const names = ['C.A.ROSETTI', 'C.A. ROSETTI', 'I.C.BRĂTIANU', 'I. L. CARAGIALE', 'ALEXANDRU I.CUZA', 'ŞTEFAN CEL MARE', 'ALEXANDRU CEL BUN']
    expect(names.map((name) => comparisonPlaceName(name).name)).toEqual(['C.A. Rosetti', 'C.A. Rosetti', 'I.C. Brătianu', 'I. L. Caragiale', 'Alexandru I. Cuza', 'Ștefan cel Mare', 'Alexandru cel Bun'])
  })

  it('gives every place in the country, from its name in capitals, the register\'s own spelling', () => {
    const { features } = JSON.parse(readFileSync('public/geojson/uat-2026-10-28.json', 'utf8')) as { readonly features: readonly { readonly properties: { readonly name: string } }[] }
    const names = features.map(({ properties }) => properties.name)
    expect(names.length).toBeGreaterThan(3000)
    // The register itself leaves out the space here.
    expect(names.flatMap((name) => { const written = comparisonPlaceName(name.toLocaleUpperCase('ro')).name; return written === name ? [] : [[name, written]] })).toEqual([['I.C.Brătianu', 'I.C. Brătianu']])
  })
})
