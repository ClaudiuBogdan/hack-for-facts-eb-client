import '@/lib/install-url-state-codec'
import { describe, expect, it } from 'vitest'
import { packSearch, unpackSearch, type CompressedSearchKey } from './compressed-search'
import { encodeUrlState } from './url-state-codec'

/** The table is the one place a value is made to travel compressed: another route's value needs only a row. */
describe('compressed search keys', () => {
  const keys: readonly CompressedSearchKey[] = [{ key: 'filter', packedKey: 'f', path: /^\/entity-analytics$/ }]
  const filter = { entity_cuis: Array.from({ length: 300 }, (_, index) => String(4266669 + index)), account_category: 'ch' }

  it('packs a listed object value under its short key, in the same place, and reads it back', () => {
    const packed = packSearch({ view: 'table', filter, page: 2 }, keys)
    expect(Object.keys(packed)).toEqual(['view', 'f', 'page'])
    expect(packed.f).toMatch(/^v1\./)
    expect(unpackSearch(packed, keys)).toEqual({ view: 'table', filter, page: 2 })
  })

  it('leaves keys that are not listed, and values that are not objects, as they are', () => {
    expect(packSearch({ filter: 'text', chart: { id: 'x' } }, keys)).toEqual({ filter: 'text', chart: { id: 'x' } })
    expect(unpackSearch({ f: 'not a token', q: 'x' }, keys)).toEqual({ f: 'not a token', q: 'x' })
  })

  it('keeps as it came a token that cannot be read, or that holds something other than an object', () => {
    const nullToken = encodeUrlState(null)
    expect(unpackSearch({ f: nullToken }, keys)).toEqual({ f: nullToken })
    expect(unpackSearch({ f: 'v1.damaged', page: 2 }, keys)).toEqual({ f: 'v1.damaged', page: 2 })
  })

  it('reads a value written in full and drops a stray token beside it, even one that decodes', () => {
    expect(unpackSearch({ filter, f: encodeUrlState({}) }, keys)).toEqual({ filter })
  })

  it('writes a damaged token back as it came, never a value in its place', () => {
    expect(packSearch({ filter: { entity_cuis: [] }, f: 'v1.damaged', page: 2 }, keys)).toEqual({ f: 'v1.damaged', page: 2 })
  })

  it('leaves a value too big to compress as it was, rather than write a link it could not read', () => {
    const huge = { description: 'a'.repeat(1024 * 1024) }
    expect(packSearch({ filter: huge }, keys)).toEqual({ filter: huge })
  })

  it('writes a value changed in place from its new content, not from an earlier token', () => {
    const value = { id: 'before', entity_cuis: ['4305857'] }
    const first = packSearch({ filter: value }, keys).f
    value.id = 'after'
    const second = packSearch({ filter: value }, keys).f
    expect(second).not.toBe(first)
    expect(unpackSearch({ f: second }, keys)).toEqual({ filter: { id: 'after', entity_cuis: ['4305857'] } })
  })
})
