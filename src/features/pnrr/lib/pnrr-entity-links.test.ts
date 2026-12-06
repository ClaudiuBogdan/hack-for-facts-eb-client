import { describe, expect, it } from 'vitest'
import { entityLinksForKind } from './pnrr-entity-links'

const targets = (kind: Parameters<typeof entityLinksForKind>[0]) => entityLinksForKind(kind).map((link) => link.to)

describe('entityLinksForKind', () => {
  it('sends a public institution to its budget and its procurement', () => {
    expect(targets('public_entity')).toEqual(['/entities/$cui', '/procurement/institutions/$cui'])
  })

  it('sends a company to its profile and the contracts it won', () => {
    expect(targets('company')).toEqual(['/companies/$cui', '/procurement/suppliers/$cui'])
  })

  it('sends an NGO to its profile', () => {
    expect(targets('ngo')).toEqual(['/ngos/$cui'])
  })

  it('offers none of our pages when the kind is unknown', () => {
    expect(targets(null)).toEqual([])
  })
})
