import { describe, expect, it } from 'vitest'
import { readServerUatNames, uatNameEntries, uatNamesFromEntries, uatNamesFromShapes } from './map-viewer-uat-names'

const shapes = {
  type: 'FeatureCollection',
  features: [
    { type: 'Feature', geometry: null, properties: { natcode: '155243', name: 'Timișoara', natLevName: 'Municipiu reședință de județ', county: ' Timiș ' } },
    { type: 'Feature', geometry: null, properties: { natcode: '1001', name: '', county: 'Alba' } },
    { type: 'Feature', geometry: null, properties: { name: 'Fără cod' } },
  ],
}

describe('the UAT names', () => {
  it('name the rows as the table does, and travel as plain triples', () => {
    const names = uatNamesFromShapes(shapes as never, 'UAT')
    expect(names.get('1001')).toEqual({ uatName: 'UAT 1001', countyName: 'Alba' })
    expect(names.get('155243')?.countyName).toBe('Timiș')
    expect(names.size).toBe(2)
    expect(uatNamesFromEntries(uatNameEntries(names))).toEqual(names)
  })

  it('are read on the server from the public shapes file, a few hundred KB of names, not the shapes', async () => {
    // Vitest has no Start compiler: the isomorphic function runs its server side, from the checkout's `public`.
    const entries = await readServerUatNames('UAT')
    expect(entries.length).toBeGreaterThan(3000)
    expect(entries.every(([code, name]) => code.length > 0 && name.length > 0)).toBe(true)
    expect(JSON.stringify(entries).length).toBeLessThan(400_000)
  })
})
