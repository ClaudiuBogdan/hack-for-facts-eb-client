import { describe, expect, it } from 'vitest'
import type { EntitySearchHit } from '@/schemas/entity-search'
import { electionsHrefOf } from './cautare'

const hit = (extra: Partial<EntitySearchHit>): EntitySearchHit => ({
  id: '1',
  docType: 'organization',
  title: 'PRIMĂRIA MUNICIPIULUI CLUJ-NAPOCA',
  subtitle: null,
  snippet: null,
  countyName: 'Cluj',
  roles: [],
  isUat: true,
  isActive: true,
  identifiers: ['4305857'],
  docId: null,
  docKey: null,
  url: null,
  score: null,
  href: '/entities/4305857',
  isExternal: false,
  ...extra,
})

describe('electionsHrefOf', () => {
  it('opens a city hall on its county’s Hartă, whatever the index’s spelling of the county', () => {
    expect(electionsHrefOf(hit({}))).toBe('/alegeri/analize?tip=harta&judet=CJ')
    expect(electionsHrefOf(hit({ countyName: 'JUDETUL BISTRITA-NASAUD' }))).toBe('/alegeri/analize?tip=harta&judet=BN')
    expect(electionsHrefOf(hit({ countyName: 'Municipiul București' }))).toBe('/alegeri/analize?tip=harta&judet=B')
  })

  it('keeps any other institution’s own page, and a county it cannot read', () => {
    expect(electionsHrefOf(hit({ isUat: false }))).toBeNull()
    expect(electionsHrefOf(hit({ countyName: null }))).toBeNull()
    expect(electionsHrefOf(hit({ countyName: 'Necunoscut' }))).toBeNull()
  })
})
