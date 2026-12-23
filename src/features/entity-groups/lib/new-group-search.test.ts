import { describe, expect, it } from 'vitest'

import { parseAppSearch, stringifyAppSearch } from '@/lib/router-search-codec'
import { readDraftAddress } from './new-group-address'
import { newGroupSearchSchema } from './new-group-search'

/** The address as the router reads it, then as the page does. */
const read = (address: string) => readDraftAddress(newGroupSearchSchema.parse(parseAppSearch(address)))

describe('newGroupSearchSchema', () => {
  it.each([
    ['', { cuis: [], name: '' }],
    ['?cuis=4305857-4485391&name=Zona%20Cluj', { cuis: ['4305857', '4485391'], name: 'Zona Cluj' }],
    // One code arrives as a number.
    ['?cuis=4267117', { cuis: ['4267117'], name: '' }],
    ['?cuis=%224267117%22', { cuis: ['4267117'], name: '' }],
    // Another spelling, twice the same code, parts that are no code.
    ['?cuis=RO4485391-4305857-4305857-abc', { cuis: ['4305857', '4485391'], name: '' }],
    ['?cuis=abc', { cuis: [], name: '' }],
    // No text at all: the page opens empty.
    ['?cuis=[4305857,4485391]', { cuis: [], name: '' }],
    ['?cuis={"a":1}', { cuis: [], name: '' }],
    ['?cuis=true', { cuis: [], name: '' }],
    ['?cuis=1e999', { cuis: [], name: '' }],
    ['?name=2e3', { cuis: [], name: '2e3' }],
    ['?name=2024', { cuis: [], name: '2024' }],
    ['?name=[1]', { cuis: [], name: '' }],
    ['?name=%20%20', { cuis: [], name: '' }],
  ])('reads %s', (address, expected) => {
    expect(read(address)).toEqual(expected)
  })

  it('drops a language it does not know, and keeps the two it does', () => {
    expect(newGroupSearchSchema.parse({ lang: 'de' }).lang).toBeUndefined()
    expect(newGroupSearchSchema.parse({ lang: 'en' }).lang).toBe('en')
  })

  it('leaves one code as the address wrote it, so the server sends no redirect', () => {
    const search = newGroupSearchSchema.parse(parseAppSearch('?cuis=4267117'))
    expect(stringifyAppSearch(search)).toBe('?cuis=4267117')
  })
})
