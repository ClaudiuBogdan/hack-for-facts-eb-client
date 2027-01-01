import { describe, expect, it } from 'vitest'
import { getPnrrUatLabel } from './pnrr-uat-labels'

describe('PNRR UAT labels', () => {
  it('resolves UAT chip labels from the compact entity directory', () => {
    expect(getPnrrUatLabel('143450')).toBe('Municipiul Sibiu')
  })

  it.each([
    ['87665', 'Orasul Simeria'],
    ['89561', 'Orasul Geoagiu'],
    ['165817', 'Comuna Rosiesti'],
    ['27169', 'Comuna Abramut'],
  ])('names a place by itself, not by the town where its hall is registered (%s)', (siruta, name) => {
    expect(getPnrrUatLabel(siruta)).toBe(name)
  })

  it('uses the municipality label for Bucharest instead of a sector label', () => {
    expect(getPnrrUatLabel('179132')).toBe('Municipiul București')
  })
})
