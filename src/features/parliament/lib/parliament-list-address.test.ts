import { describe, expect, it } from 'vitest'
import { parseAppSearch, stringifyAppSearch } from '@/lib/router-search-codec'
import { ParliamentBillsListSearchSchema } from '@/schemas/parliament-search'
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

describe('withParliamentSiteKeys', () => {
  it('gives a link its own keys and the language of the page it is on, nothing else', () => {
    expect(withParliamentSiteKeys({ chamber: 'all' })({ lang: 'en', page: 3, q: 'buget' })).toEqual({ chamber: 'all', lang: 'en' })
    expect(withParliamentSiteKeys({ chamber: 'all' })({ page: 3 })).toEqual({ chamber: 'all' })
  })
})
