import { describe, expect, it } from 'vitest'
import { createDaSupplierNameCache, DA_SUPPLIER_NAME_TTL_MS } from './da-supplier-name-cache'

describe('createDaSupplierNameCache', () => {
  it('misses what it never kept, and gives back what it kept, a name, a code-only blank or no name', () => {
    const cache = createDaSupplierNameCache()
    expect(cache.get('v1', '14837428', 0)).toBeUndefined()
    cache.set('v1', '14837428', 'SERVED NAME SRL', 0)
    cache.set('v1', '30111223', '', 0)
    cache.set('v1', '1234', null, 0)
    expect(cache.get('v1', '14837428', 1)).toEqual({ name: 'SERVED NAME SRL', expires: DA_SUPPLIER_NAME_TTL_MS })
    expect(cache.get('v1', '30111223', 1)?.name).toBe('')
    expect(cache.get('v1', '1234', 1)?.name).toBeNull()
  })

  it('keeps an entry for a few minutes, not past them', () => {
    const cache = createDaSupplierNameCache()
    cache.set('v1', '14837428', 'SERVED NAME SRL', 1_000)
    expect(DA_SUPPLIER_NAME_TTL_MS).toBe(5 * 60 * 1000)
    expect(cache.get('v1', '14837428', 1_000 + DA_SUPPLIER_NAME_TTL_MS - 1)?.name).toBe('SERVED NAME SRL')
    expect(cache.get('v1', '14837428', 1_000 + DA_SUPPLIER_NAME_TTL_MS)).toBeUndefined()
    // Gone, not served stale: an earlier clock does not bring it back.
    expect(cache.get('v1', '14837428', 1_000)).toBeUndefined()
  })

  it('keeps each disclosure publication apart, and a code apart from the code as written another way', () => {
    const cache = createDaSupplierNameCache()
    cache.set('on:t1:d6:2026-11-18T03:10:00.123456Z', '14837428', 'SERVED NAME SRL', 0)
    expect(cache.get('on:t1:d6:2026-11-19T03:10:00.123456Z', '14837428', 1)).toBeUndefined()
    expect(cache.get('on:t1:d6:2026-11-18T03:10:00.123456Z', '014837428', 1)).toBeUndefined()
    // No publication and code can be read as another pair.
    cache.set('a', 'b|c', 'ONE', 0)
    expect(cache.get('a|b', 'c', 1)).toBeUndefined()
  })

  it('holds at most its bound: the oldest entry goes, and one written again counts as the newest', () => {
    const cache = createDaSupplierNameCache({ maxEntries: 2 })
    cache.set('v1', '1', 'ONE', 0)
    cache.set('v1', '2', 'TWO', 0)
    cache.set('v1', '1', 'ONE', 1)
    cache.set('v1', '3', 'THREE', 2)
    expect(cache.get('v1', '2', 3)).toBeUndefined()
    expect(cache.get('v1', '1', 3)?.name).toBe('ONE')
    expect(cache.get('v1', '3', 3)?.name).toBe('THREE')
  })
})
