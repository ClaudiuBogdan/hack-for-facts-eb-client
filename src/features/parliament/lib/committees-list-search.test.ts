import { describe, expect, it } from 'vitest'
import { parseAppSearch } from '@/lib/router-search-codec'
import { mergeListSearch } from '../hooks/use-list-search-update'
import {
  COMMITTEES_NUMBER_KEYS,
  committeesAddressPatch,
  parseCommitteesListSearch,
  resolveCommitteesListSearch,
} from './committees-list-search'

/** An address as the router reads it, then as the list reads it. */
const fromAddress = (query: string) => {
  const parsed = parseCommitteesListSearch(parseAppSearch(query))
  return { parsed, resolved: resolveCommitteesListSearch(parsed) }
}

describe('the Comisii address', () => {
  it('opens on both chambers of the current legislature, every type, no search', () => {
    const { parsed, resolved } = fromAddress('')
    expect(parsed).toEqual({})
    expect(resolved).toEqual({ chamber: 'all', legislatura: '2024', tip: 'all', q: undefined })
  })

  it('keeps today’s four keys and their values', () => {
    expect(fromAddress('?legislatura=%222020%22&q=1989&chamber=senat&tip=joint').resolved).toEqual({
      chamber: 'senat',
      legislatura: '2020',
      tip: 'joint',
      q: '1989',
    })
    expect(fromAddress('?legislatura=all&chamber=camera_deputatilor&tip=permanent&q=buget').resolved).toEqual({
      chamber: 'camera_deputatilor',
      legislatura: 'all',
      tip: 'permanent',
      q: 'buget',
    })
  })

  it('answers an unreadable value with an explicit undefined, so the root’s raw copy does not survive', () => {
    // `?chamber=camera` used to reach the Camera read as "camera" and the page showed the Senate alone.
    const { parsed } = fromAddress('?chamber=camera&legislatura=1234&tip=junk&q=')
    expect(parsed).toEqual({ chamber: undefined, legislatura: undefined, tip: undefined, q: undefined })
    expect(Object.keys(parsed).sort()).toEqual(['chamber', 'legislatura', 'q', 'tip'])
    // Merged over the root's raw search, as the router does.
    const merged = { ...parseAppSearch('?chamber=camera&legislatura=1234&tip=junk&q=&lang=en'), ...parsed }
    expect(resolveCommitteesListSearch(merged)).toEqual({ chamber: 'all', legislatura: '2024', tip: 'all', q: undefined })
  })

  it('keeps a year typed by hand as the number the router reads, so the address is not rewritten', () => {
    const { parsed, resolved } = fromAddress('?legislatura=2020&q=1989')
    expect(parsed).toEqual({ legislatura: 2020, q: 1989 })
    expect(resolved.legislatura).toBe('2020')
    expect(resolved.q).toBe('1989')
  })

  it('writes no default to the address, and a picked year as a bare number', () => {
    expect(committeesAddressPatch({ chamber: 'all', legislatura: '2024', tip: 'all', q: '  ' })).toEqual({
      chamber: undefined,
      legislatura: undefined,
      tip: undefined,
      q: undefined,
    })
    const after = mergeListSearch({ lang: 'en', chamber: 'senat' }, committeesAddressPatch({ legislatura: '2020' }), COMMITTEES_NUMBER_KEYS)
    expect(after).toEqual({ lang: 'en', chamber: 'senat', legislatura: 2020 })
    expect(mergeListSearch(after, committeesAddressPatch({ legislatura: 'all' }), COMMITTEES_NUMBER_KEYS)).toEqual({ lang: 'en', chamber: 'senat', legislatura: 'all' })
    expect(mergeListSearch(after, committeesAddressPatch({ legislatura: '2024' }), COMMITTEES_NUMBER_KEYS)).toEqual({ lang: 'en', chamber: 'senat' })
  })

  it('reads its own writes back', () => {
    const written = mergeListSearch({}, committeesAddressPatch({ legislatura: '2016', q: 'buget' }), COMMITTEES_NUMBER_KEYS)
    expect(resolveCommitteesListSearch(parseCommitteesListSearch(written))).toEqual({ chamber: 'all', legislatura: '2016', tip: 'all', q: 'buget' })
  })
})
