import { describe, expect, it } from 'vitest'
import { stringifyAppSearch } from '@/lib/router-search-codec'
import { mergeListSearch } from './use-list-search-update'

describe('mergeListSearch', () => {
  it('keeps every other key, the language included, and puts the change on top', () => {
    expect(mergeListSearch({ lang: 'en', chamber: 'senat', page: 3 }, { chamber: 'camera', page: 1 })).toEqual({ lang: 'en', chamber: 'camera', page: 1 })
  })

  it('lets a key leave the address when it is cleared', () => {
    expect(mergeListSearch({ q: 'buget', from: '2026-01-01', lang: 'en' }, { q: '', from: undefined, to: null })).toEqual({ lang: 'en' })
  })

  it('writes page numbers unquoted, and keeps a search term that looks like a number as text', () => {
    const next = mergeListSearch({ q: '2024' }, { page: '2', pageSize: '50' })
    expect(next).toEqual({ q: '2024', page: 2, pageSize: 50 })
    expect(stringifyAppSearch(next)).toBe('?q=%222024%22&page=2&pageSize=50')
  })

  it('takes the keys a list counts in whole numbers', () => {
    expect(mergeListSearch({}, { pagina: '4', an: '2019' }, ['pagina'])).toEqual({ pagina: 4, an: '2019' })
  })
})
