import { describe, expect, it } from 'vitest'
import { parseAppSearch, stringifyAppSearch } from '@/lib/router-search-codec'
import {
  numberAsText,
  ParliamentBillsListSearchSchema,
  ParliamentMembersListSearchSchema,
  ParliamentSpeechesSearchSchema,
  ParliamentVotesListSearchSchema,
} from '@/schemas/parliament-search'
import { parliamentLegacyTabTarget, withParliamentSiteKeys } from './parliament-list-address'

describe('a search the router read as a number, on the real codec', () => {
  it('`?tab=proiecte&q=2024` keeps the search, and the list reads it back as itself: no second hop', () => {
    const legacy = parseAppSearch('?tab=proiecte&q=2024&lang=en')
    // The router reads the digits as a number…
    expect(legacy.q).toBe(2024)
    const target = parliamentLegacyTabTarget(legacy)
    // …and the redirect keeps them as the text that was typed.
    expect(target).toEqual({ to: '/parlament/proiecte', search: { q: '2024', lang: 'en' } })

    const address = stringifyAppSearch({ ...target?.search })
    const arrived = parseAppSearch(address)
    expect(arrived).toEqual({ q: '2024', lang: 'en' })
    expect(ParliamentBillsListSearchSchema.parse(arrived)).toEqual({ q: '2024' })
    expect(stringifyAppSearch({ ...ParliamentBillsListSearchSchema.parse(arrived), lang: 'en' })).toBe(address)
  })
})

describe('a typed number on a list of its own (one helper, `numberAsText`)', () => {
  const lists = [
    ['proiecte', ParliamentBillsListSearchSchema],
    ['voturi', ParliamentVotesListSearchSchema],
    ['grupuri', ParliamentMembersListSearchSchema],
    ['stenograme', ParliamentSpeechesSearchSchema],
  ] as const

  it.each(lists)('`/parlament/%s?q=785` keeps the search as text, and its one hop reads back as itself', (_list, schema) => {
    const typed = parseAppSearch('?q=785&lang=en')
    expect(typed.q).toBe(785)
    const read = schema.parse(typed) as Record<string, unknown>
    expect(read.q).toBe('785')
    // The hop the router answers with, and what that address reads to: the same, so no second hop.
    const address = stringifyAppSearch({ ...read, lang: 'en' })
    expect(schema.parse(parseAppSearch(address))).toEqual(read)
  })

  it('reads the other typed keys the same way, a list item by item, and drops a number it cannot give back', () => {
    expect(ParliamentVotesListSearchSchema.parse({ grupVot: 2024, grup: 7 })).toMatchObject({ grupVot: '2024', grup: '7' })
    expect(ParliamentMembersListSearchSchema.parse({ judet: [1, 'CJ'] })).toMatchObject({ judet: ['1', 'CJ'] })
    expect(ParliamentBillsListSearchSchema.parse({ q: 2.5 })).toEqual({ q: '2.5' })
    expect(ParliamentBillsListSearchSchema.parse({ q: Number.MAX_SAFE_INTEGER + 2 })).toEqual({ q: undefined })
    expect(numberAsText(true)).toBe(true)
  })
})

describe('withParliamentSiteKeys', () => {
  it('gives a link its own keys and the language of the page it is on, nothing else', () => {
    expect(withParliamentSiteKeys({ chamber: 'all' })({ lang: 'en', page: 3, q: 'buget' })).toEqual({ chamber: 'all', lang: 'en' })
    expect(withParliamentSiteKeys({ chamber: 'all' })({ page: 3 })).toEqual({ chamber: 'all' })
  })
})
