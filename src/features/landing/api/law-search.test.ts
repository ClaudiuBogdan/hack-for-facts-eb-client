import { beforeEach, describe, expect, it, vi } from 'vitest'
import { legalStatusOfHit } from '@/features/landing/components/search/search-parts'
import { lawRow, searchLawsLive } from './law-search'

const graphqlQuery = vi.fn()
vi.mock('@/lib/graphql/graphql-client', () => ({ graphqlQuery: (...args: readonly unknown[]) => graphqlQuery(...args) }))

const NAMED = {
  actId: '99147', displayCitation: 'OUG nr. 57/2019', status: 'ABROGAT_PARTIAL',
  canonical: { den: ' ORDONANȚĂ DE URGENȚĂ nr. 57 din 3 iulie 2019 ', title: 'ORD DE URGENTA 57 03/07/2019' },
}

describe('lawRow', () => {
  it('titles an act by its name, with the citation as its identifier and its own page as the link', () => {
    const row = lawRow(NAMED)
    expect(row).toMatchObject({
      id: 'law:99147', docType: 'legal_act', title: 'ORDONANȚĂ DE URGENȚĂ nr. 57 din 3 iulie 2019',
      identifiers: ['OUG nr. 57/2019'], href: '/legislation/acts/99147', isExternal: false, docKey: '99147',
    })
    // The status is read where the field's own act rows carry it.
    expect(legalStatusOfHit(row.subtitle)).toBe('abrogat-partial')
  })
  it('falls back to the short title, then to the citation alone', () => {
    expect(lawRow({ ...NAMED, canonical: { den: ' ', title: 'ORD DE URGENTA 57 03/07/2019' } }).title).toBe('ORD DE URGENTA 57 03/07/2019')
    expect(lawRow({ ...NAMED, canonical: null })).toMatchObject({ title: 'OUG nr. 57/2019', identifiers: [] })
  })
  it('draws no status for an act without one', () => {
    expect(legalStatusOfHit(lawRow({ ...NAMED, status: null }).subtitle)).toBeNull()
  })
})

describe('searchLawsLive', () => {
  beforeEach(() => graphqlQuery.mockReset())

  it('asks the laws’ search for acts in force only, and gives up with the caller', async () => {
    graphqlQuery.mockResolvedValue({ legalSearch: { acts: [{ act: NAMED }] } })
    const caller = new AbortController()
    const rows = await searchLawsLive('codul administrativ', caller.signal)
    expect(rows.map((row) => row.docKey)).toEqual(['99147'])
    const [query, variables, options] = graphqlQuery.mock.calls[0] as [string, unknown, { signal: AbortSignal }]
    expect(query).toContain('channel: docs')
    expect(query).toContain('includeHistorical: false')
    expect(variables).toEqual({ q: 'codul administrativ', limit: 8 })
    expect(options.signal.aborted).toBe(false)
    caller.abort()
    expect(options.signal.aborted).toBe(true)
  })
})
