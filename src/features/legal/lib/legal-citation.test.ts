import { describe, expect, it } from 'vitest'
import { labelCarriesCitation, numberNotHeld, parseExactCitation, parseLegalCitationShape } from './legal-citation'

/**
 * The shape decides which empty-state message the Caută tab shows, so both
 * directions are pinned: every citation spelling the server's grammar accepts
 * must parse, and names/phrases must NOT — a phrase misread as a citation
 * would swap the load-bearing honesty message for "check the number".
 */
describe('parseLegalCitationShape', () => {
  it('parses the common citation spellings', () => {
    expect(parseLegalCitationShape('Legea 53/2003')).toEqual({
      actType: 'lege',
      actNumber: '53',
      actYear: 2003,
    })
    expect(parseLegalCitationShape('legea nr. 53/2003')).toEqual({
      actType: 'lege',
      actNumber: '53',
      actYear: 2003,
    })
    expect(parseLegalCitationShape('OUG 57 / 2019')).toEqual({
      actType: 'oug',
      actNumber: '57',
      actYear: 2019,
    })
    expect(parseLegalCitationShape('hg 1/2016')?.actType).toBe('hotarare')
    expect(parseLegalCitationShape('L 227/2015')?.actType).toBe('lege')
  })

  it('returns null for names and phrases — they take the honesty path', () => {
    expect(parseLegalCitationShape('codul muncii')).toBeNull()
    expect(parseLegalCitationShape('concediu de odihnă')).toBeNull()
    expect(parseLegalCitationShape('contract individual de munca')).toBeNull()
    // A number without a type word is not a citation the server shortcuts.
    expect(parseLegalCitationShape('227/2015')).toBeNull()
    // A type word without a number is a name.
    expect(parseLegalCitationShape('legea muncii')).toBeNull()
  })

  it('rejects out-of-range years like the server does', () => {
    expect(parseLegalCitationShape('legea 1/1700')).toBeNull()
    expect(parseLegalCitationShape('legea 1/2200')).toBeNull()
  })
})

/**
 * The server's whole-query grammar (`parseExactCitation`, server `core/citation.ts`): the query IS one citation, and
 * nothing else. The finder's numbered card answers only such a query (review astra-client-12).
 */
describe('parseExactCitation', () => {
  it('reads a query that is one citation, in the server’s spellings', () => {
    expect(parseExactCitation('Legea 98/2016')).toEqual({ actType: 'lege', actNumber: '98', actYear: 2016 })
    expect(parseExactCitation('legea nr. 53/2003')).toEqual({ actType: 'lege', actNumber: '53', actYear: 2003 })
    expect(parseExactCitation('OUG 57 / 2019')).toEqual({ actType: 'oug', actNumber: '57', actYear: 2019 })
    expect(parseExactCitation('O.U.G. nr.57/2019')).toEqual({ actType: 'oug', actNumber: '57', actYear: 2019 })
    expect(parseExactCitation('H.G. 1/2016.')).toEqual({ actType: 'hotarare', actNumber: '1', actYear: 2016 })
    expect(parseExactCitation('Hotărârea nr. 206/1996')?.actType).toBe('hotarare')
  })

  it('reads the year after „din”, alone or in the act’s date (server 0edb8555)', () => {
    const law = { actType: 'lege', actNumber: '227', actYear: 2015 }
    expect(parseExactCitation('legea 227 din 2015')).toEqual(law)
    expect(parseExactCitation('Legea nr. 227 din 8 septembrie 2015')).toEqual(law)
    expect(parseLegalCitationShape('Legea nr. 227 din 8 septembrie 2015 privind Codul fiscal')).toEqual(law)
    expect(parseExactCitation('Legea nr. 227 din 8 septembrie 2015 privind Codul fiscal')).toBeNull()
    expect(parseExactCitation('legea 227 din toamna 2015')).toBeNull()
  })

  it('refuses a query that says more than one citation: words around it, a second citation, issuer words', () => {
    expect(parseExactCitation('Legea de modificare a Legii 53/2003')).toBeNull()
    expect(parseExactCitation('legea 227/2015 și legea 95/2006')).toBeNull()
    expect(parseExactCitation('ordinul ministrului finanțelor nr. 1/2020')).toBeNull()
    expect(parseExactCitation('Legea 98/2016 art. 5')).toBeNull()
    expect(parseExactCitation('codul muncii')).toBeNull()
    expect(parseExactCitation('legea 1/1700')).toBeNull()
  })
})

describe('labelCarriesCitation', () => {
  const citation = (q: string) => {
    const shape = parseLegalCitationShape(q)
    if (shape === null) throw new Error(`not a citation: ${q}`)
    return shape
  }

  it('matches the resolver’s label by number and year, whatever the type word', () => {
    expect(labelCarriesCitation('Legea nr. 53/2003', citation('Legea 53/2003'))).toBe(true)
    expect(labelCarriesCitation('OUG nr. 57/2019', citation('ordonanta 57/2019'))).toBe(true)
    expect(labelCarriesCitation('Hotărârea nr. 1/2016', citation('hg 01/2016'))).toBe(true)
  })

  it('refuses another number, another year, or a label with no number', () => {
    expect(labelCarriesCitation('Legea nr. 530/2003', citation('Legea 53/2003'))).toBe(false)
    expect(labelCarriesCitation('Legea nr. 53/2004', citation('Legea 53/2003'))).toBe(false)
    expect(labelCarriesCitation('Codul fiscal din 2003', citation('Legea 53/2003'))).toBe(false)
  })

  it('reads the label’s whole number, never its tail (astra-client-12)', () => {
    expect(labelCarriesCitation('Legea nr. 123456/2020', citation('Legea 23456/2020'))).toBe(false)
    expect(labelCarriesCitation('Legea nr. 53/20030', citation('Legea 53/2003'))).toBe(false)
  })
})

describe('numberNotHeld', () => {
  const act = (actType: string, displayCitation: string) => ({ act: { actType, displayCitation } })
  const asked = { q: 'legea 393/2004', hits: [], acts: [act('rectificare', 'Rectificare nr. 393/2004'), act('lege', 'Legea nr. 216/2005')], unhydratedHits: 0, narrowed: false, stale: false }

  it('is said when neither the resolver nor the search has the act, whatever else carries its number', () => {
    expect(numberNotHeld(asked)).toBe(true)
    expect(numberNotHeld({ ...asked, acts: [] })).toBe(true)
  })

  it('is never said without both answers to this question, under a filter, or of words', () => {
    expect(numberNotHeld({ ...asked, hits: null })).toBe(false)
    expect(numberNotHeld({ ...asked, stale: true })).toBe(false)
    expect(numberNotHeld({ ...asked, narrowed: true })).toBe(false)
    expect(numberNotHeld({ ...asked, unhydratedHits: 2 })).toBe(false)
    expect(numberNotHeld({ ...asked, q: 'statutul aleșilor locali' })).toBe(false)
    expect(numberNotHeld({ ...asked, q: 'legea 393/2004 și legea 215/2001' })).toBe(false)
  })

  it('is not said when the search has the act under a name without its number', () => {
    const named = { act: { actType: 'lege', actNumber: '393', actYear: 2004, displayCitation: 'STATUTUL ALEȘILOR LOCALI din 28 septembrie 2004' } }
    expect(numberNotHeld({ ...asked, acts: [named] })).toBe(false)
    // An act without a number is not number zero.
    expect(numberNotHeld({ ...asked, q: 'legea 0/2004', acts: [{ act: { ...named.act, actNumber: null } }] })).toBe(true)
    // Another type or another year is another act.
    expect(numberNotHeld({ ...asked, acts: [{ act: { ...named.act, actType: 'hotarare' } }, { act: { ...named.act, actYear: 2005 } }] })).toBe(true)
  })

  it('is not said when either of them has the act', () => {
    expect(numberNotHeld({ ...asked, hits: [{}] })).toBe(false)
    expect(numberNotHeld({ ...asked, acts: [act('lege', 'Legea nr. 393/2004')] })).toBe(false)
  })
})
