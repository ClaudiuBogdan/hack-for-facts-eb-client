import { describe, expect, it } from 'vitest'
import { UAT_MAP_GEOMETRY } from '@/components/maps/uat/uat-map-geometry'
import { findClaim } from '@/features/studies/components/use-study'
import { CLAIMS } from '@/features/studies/content/populatia-si-mobilitatea-romaniei'
import { metropolitanLayers, layersFrom } from './d02.rings.data'
import { RING_LAYERS, RING_RESIDENTS } from './d02.rings.layers'

describe('rural metropolitan map', () => {
  const rings = layersFrom(RING_LAYERS, RING_RESIDENTS)
  const { kind } = UAT_MAP_GEOMETRY
  const layers = metropolitanLayers(rings, kind)

  it('fills only the metropolitan UATs, including urban ones', () => {
    expect(layers.filter((layer) => layer !== 3)).toHaveLength(findClaim(CLAIMS, 'GEO.units').value)
    expect(layers.every((layer, i) => (layer === 3) === (rings[i] === 3))).toBe(true)
    expect(layers.every((layer, i) => layer === 3 || (kind[i] === 'comuna' ? layer === rings[i] : layer === 0))).toBe(true)
    expect(layers.includes(1) && layers.includes(2)).toBe(true)
  })

  it.each(['inside', 'outside'])('reconciles the %s communes and their residents with the census claims', (group) => {
    const values = RING_RESIDENTS.filter((_, i) =>
      group === 'inside' ? layers[i] === 1 || layers[i] === 2 : layers[i] === 3 && kind[i] === 'comuna',
    )
    expect(values).toHaveLength(findClaim(CLAIMS, `RU.${group}.units`).value)
    const claim = findClaim(CLAIMS, group === 'inside' ? 'RU.inside.residents' : 'RU.outside.share')
    expect(values.reduce((sum, value) => sum + value, 0)).toBe(claim.numerator)
  })
})
