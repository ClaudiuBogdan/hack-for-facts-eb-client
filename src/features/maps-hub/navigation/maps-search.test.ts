import { describe, expect, it } from 'vitest'
import {
  isMapsHubPath,
  mapsLangSearch,
  validateMapsHubSearch,
  validateNewMapSearch,
  validateSeriesHubSearch,
  validateSeriesPageSearch,
} from './maps-search'

describe('the maps search readers', () => {
  it('keeps lang and unknown keys, drops bad values of its own keys', () => {
    expect(validateSeriesHubSearch({ n: 'abc', sort: 'evil', scope: 1, q: '', lang: 'en', mapZoom: 7 })).toEqual({ lang: 'en', mapZoom: 7 })
  })

  it('never throws', () => {
    for (const raw of [{ draftId: ['x'] }, { from: { a: 1 } }, { filled: 7 }, { details: 'yes' }, { n: -20 }, { n: 30 }]) {
      expect(() => validateSeriesPageSearch(raw as Record<string, unknown>)).not.toThrow()
    }
    for (const raw of [null, undefined, 'x', 7] as unknown[]) {
      expect(() => validateMapsHubSearch(raw as Record<string, unknown>)).not.toThrow()
    }
  })

  it('keeps valid values unchanged, and reads a whole number as its text', () => {
    expect(validateSeriesPageSearch({ draftId: 'd-1', filled: 0, valuesView: 'map', details: 1, from: 'm1' })).toEqual({
      draftId: 'd-1',
      filled: 0,
      valuesView: 'map',
      details: 1,
      from: 'm1',
    })
    expect(validateSeriesPageSearch({ from: 123, vq: 2024, cloneRef: 77 })).toEqual({ from: '123', vq: '2024', cloneRef: '77' })
  })

  it('reads a number that is not whole as unreadable: its text is already lost', () => {
    const out = validateSeriesPageSearch({ from: 1.5, vq: 1e21 })
    expect(out).toHaveProperty('from', undefined)
    expect(out).toHaveProperty('vq', undefined)
  })

  it('reads a numeric draft id as unreadable: the app mints only UUIDs, and the page starts a fresh draft', () => {
    for (const draftId of [123, '123', 1.5, '-4']) expect(validateSeriesPageSearch({ draftId })).toHaveProperty('draftId', undefined)
    expect(validateSeriesPageSearch({ draftId: 'f47ac10b-58cc-4372-a567-0e02b2c3d479' }).draftId).toBe('f47ac10b-58cc-4372-a567-0e02b2c3d479')
  })

  it('gives back every maps key it was given, as undefined when unreadable (the parent search would restore a missing one)', () => {
    const raw = { draftId: ['x'], from: { a: 1 }, filled: 7, details: 'yes', valuesView: 'grid', import: 2, vq: ' ', county: 'x'.repeat(201) }
    const out = validateSeriesPageSearch(raw)
    expect(Object.keys(out).sort()).toEqual(Object.keys(raw).sort())
    expect(Object.values(out).every((value) => value === undefined)).toBe(true)
  })

  it('keeps a page size only when it is a whole multiple of 20 from 20 up', () => {
    expect(validateMapsHubSearch({ n: 40 })).toEqual({ n: 40 })
    for (const n of [0, -20, 30, 20.5, '40', 'abc']) expect(validateMapsHubSearch({ n })).toHaveProperty('n', undefined)
  })

  it('keeps the sort by name, the public scope and a query, as given', () => {
    expect(validateSeriesHubSearch({ q: ' Cluj ', sort: 'name', scope: 'public', n: 20 })).toEqual({ q: ' Cluj ', sort: 'name', scope: 'public', n: 20 })
  })

  it('passes the map viewport and the new map’s state through untouched', () => {
    const state = { series: [{ id: 's1' }] }
    const center = [45.9, 24.9]
    const out = validateNewMapSearch({ cloneRef: 'c1', state, mapCenter: center, mapZoom: 7, lang: 'en' })
    expect(out).toEqual({ cloneRef: 'c1', state, mapCenter: center, mapZoom: 7, lang: 'en' })
    expect(out.state).toBe(state)
    expect(out.mapCenter).toBe(center)
    expect(validateNewMapSearch({ cloneRef: '' })).toHaveProperty('cloneRef', undefined)
  })

  it('carries lang only for English', () => {
    expect(mapsLangSearch('en')).toEqual({ lang: 'en' })
    expect(mapsLangSearch('ro')).toEqual({})
    expect(mapsLangSearch(undefined)).toEqual({})
    expect(mapsLangSearch(null)).toEqual({})
    // The same object each time: a dependency of a memo or an effect.
    expect(mapsLangSearch('en')).toBe(mapsLangSearch('en'))
    expect(mapsLangSearch('ro')).toBe(mapsLangSearch(undefined))
  })

  it('knows the two hub paths', () => {
    expect(['/maps/editor', '/maps/editor/', '/maps/datasets', '/maps/datasets/'].every(isMapsHubPath)).toBe(true)
    expect(['/maps/editor/abc', '/maps/datasets/new', '/', '/maps', '/maps/editors'].some(isMapsHubPath)).toBe(false)
  })
})
