import { describe, expect, it } from 'vitest'
import { readAddressQuery, searchTermFromAddress } from '@/features/landing/lib/address-search-term'
import { parseAppSearch, parseRouterSearch, stringifyAppSearch } from './router-search-codec'

/**
 * The router's real codec, as the landing's `/?q=` reads it
 * (docs/design/landing-search-query-param.md, decision 2): a link's standard
 * query string in, the field's text out, and the validated search serialised
 * back to the address it came from — a difference would be a server redirect.
 */
const qOf = (search: string): unknown => (parseAppSearch(search) as Record<string, unknown>).q
const termOf = (search: string) => searchTermFromAddress(readAddressQuery(qOf(search)))
const validated = (search: string) => {
  const q = readAddressQuery(qOf(search))
  return stringifyAppSearch(q === undefined ? {} : { q })
}

describe('the app search codec, for the landing search', () => {
  it('reads a link’s spaces, plus signs and diacritics as the text that was searched', () => {
    expect(termOf('?q=Ia%C8%99i+Nord')).toBe('Iași Nord')
    expect(termOf('?q=Ia%C8%99i%20Nord')).toBe('Iași Nord')
    expect(termOf('?q=C%2B%2B')).toBe('C++')
    expect(termOf('?q=50%25')).toBe('50%')
  })

  it('reads a number-only search — a CUI — as its digits, leading zeros kept', () => {
    expect(qOf('?q=2816464')).toBe(2816464)
    expect(termOf('?q=2816464')).toBe('2816464')
    expect(termOf('?q=007')).toBe('007')
    expect(termOf('?q=true')).toBe('true')
  })

  it('reads the same text from a router-built link', () => {
    for (const text of ['2816464', '007', 'true', 'Primăria "Cluj"', '"citat"', 'C++ & co']) {
      expect(termOf(stringifyAppSearch({ q: text }))).toBe(text)
    }
  })

  it('serialises a validated search back to the address it came from', () => {
    for (const search of ['?q=2816464', '?q=007', '?q=primaria', '?q=Ia%C8%99i%20Nord', '?q=C%2B%2B', '?q=true']) {
      expect(validated(search)).toBe(search)
    }
  })

  it('reads a repeated q as no search', () => {
    expect(termOf('?q=a&q=b')).toBeUndefined()
  })

  it('reads a value wrapped in double quotes as a JSON string (the known limit)', () => {
    expect(termOf('?q=%22primaria%20cluj%22')).toBe('primaria cluj')
  })
})

/** The group page's title (`/entities/group/<CUIs>?name=`) is free text: it arrives as written, never as a number. */
describe('the app search codec, for ?name=', () => {
  const nameOf = (search: string): unknown => parseAppSearch(search).name

  it.each([
    ['2e3', '2e3'],
    ['1.50', '1.50'],
    ['2024', '2024'],
    ['007', '007'],
    ['true', 'true'],
    ['false', 'false'],
    ['null', 'null'],
    ['Zona+Cluj', 'Zona Cluj'],
    ['Zona%20Cluj', 'Zona Cluj'],
    ['', ''],
  ])('reads ?name=%s as the text %s', (written, name) => {
    expect(nameOf(`?name=${written}`)).toBe(name)
    expect(nameOf(`name=${written}&year=2024`)).toBe(name)
  })

  it('reads the quoted form the app writes as the text in the quotes', () => {
    expect(nameOf('?name=%222024%22')).toBe('2024')
    expect(nameOf('?name=%222e3%22')).toBe('2e3')
  })

  it('reads a list or an object as before: the redirect check decodes a code hidden in one', () => {
    expect(nameOf('?name=[1]')).toEqual([1])
    expect(nameOf('?name=%7B%22a%22:1%7D')).toEqual({ a: 1 })
  })

  it('reads a repeated name as before: every value, each as JSON', () => {
    expect(nameOf('?name=2024&name=Zona')).toEqual([2024, 'Zona'])
  })

  it.each(['2e3', '1.50', '2024', '007', 'true', 'null', 'Zona Cluj', 'C++ & co'])('gives back the name %s from the address it writes', (name) => {
    expect(nameOf(stringifyAppSearch({ name }))).toBe(name)
  })

  it.each(['?name=2e3', '?name=1.50', '?name=2024', '?name=007', '?name=true', '?name=Zona+Cluj'])('settles %s in one rewrite, never a redirect loop', (search) => {
    const once = stringifyAppSearch(parseAppSearch(search))
    expect(stringifyAppSearch(parseAppSearch(once))).toBe(once)
  })

  it('reads the same values under another key as before, a nested name too', () => {
    expect(parseAppSearch('?q=2e3&a=007&b=true&c=null&d=Zona+Cluj&e=%222024%22&f=1.50')).toEqual({ q: 2000, a: '007', b: true, c: null, d: 'Zona Cluj', e: '2024', f: 1.5 })
    expect(parseAppSearch('?filter=%7B%22name%22:2e3%7D')).toEqual({ filter: { name: 2000 } })
  })
})

describe('a key named constructor, as the router reads an address', () => {
  // The router compares two addresses by asking each value for its `constructor.prototype`: `?constructor=null` made every page a 500.
  it('is left out, on its own or inside a value; the rest is read as ever', () => {
    expect(parseRouterSearch('?constructor=null&lang=en')).toEqual({ lang: 'en' })
    expect(Object.keys(parseRouterSearch('?constructor=1'))).toEqual([])
    const nested = encodeURIComponent(JSON.stringify({ a: [{ constructor: null, b: 1 }], c: 'constructor' }))
    expect(parseRouterSearch(`?filter=${nested}`)).toEqual({ filter: { a: [{ b: 1 }], c: 'constructor' } })
    for (const address of ['', '?lang=en&q=65', '?filter=%7B%22a%22%3A%5B1%2Cnull%5D%7D']) expect(parseRouterSearch(address)).toEqual(parseAppSearch(address))
  })

  it('stays in the plain reading: the redirect check looks for a personal code in the whole address', () => {
    expect(Object.keys(parseAppSearch('?constructor=1'))).toEqual(['constructor'])
  })

  it('reads a value nested as deep, or a list as long, as an address can hold', () => {
    const deep = `${'['.repeat(6000)}${']'.repeat(6000)}`
    expect(() => parseRouterSearch(`?a=${deep}`)).not.toThrow()
    // A compressed value unpacks to far more than the address is long.
    expect(() => parseRouterSearch(`?a=[${'1,'.repeat(300_000)}1]`)).not.toThrow()
  })
})
