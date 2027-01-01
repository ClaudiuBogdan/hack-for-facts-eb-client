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

describe('the citation as people write it out (server 65c43d45, 50cefbee)', () => {
  it.each([
    ['Ordonanța de urgență nr. 4/2026', 'oug', '4', 2026],
    ['Ordonanţa de urgenţă a Guvernului nr. 57/2019', 'oug', '57', 2019],
    ['Ordonanța Guvernului nr. 2/2001', 'og', '2', 2001],
    ['Hotărârea Guvernului nr. 1/2016', 'hotarare', '1', 2016],
    ['Hotărârea Guvernului României nr. 1/2016', 'hotarare', '1', 2016],
    ['Hotărârea de Guvern nr. 1 din 11 ianuarie 2016', 'hotarare', '1', 2016],
    ['Decretul-lege nr. 118/1990', 'decret-lege', '118', 1990],
    ['decret lege 118/1990', 'decret-lege', '118', 1990],
    ['Ordinul nr. 3.993/2020', 'ordin', '3993', 2020],
    ['Hotărârea Guvernului nr. 1.146 din 18 septembrie 2007', 'hotarare', '1146', 2007],
    ['Ordinul nr.1.234 din 2020', 'ordin', '1234', 2020],
    ['Legea 12.345/2020', 'lege', '12345', 2020],
  ])('"%s" is one citation', (q, actType, actNumber, actYear) => {
    expect(parseExactCitation(q)).toEqual({ actType, actNumber, actYear })
    expect(parseLegalCitationShape(q)).toEqual({ actType, actNumber, actYear })
  })

  it.each(['Legea 1234567/2020', 'Legea 1.23/2020', 'Legea 1.234.567/2020', 'Legea 1.2345/2020', 'Legea 1. 234/2020', 'Legea 1 . 234/2020', 'Legea 1 234/2020'])(
    'does not take the end of a longer number for the number: %s',
    (q) => {
      expect(parseLegalCitationShape(q)).toBeNull()
      expect(parseExactCitation(q)).toBeNull()
    },
  )

  it('reads a number after a dot of its own, and one that a longer row of dots parts from the digit before, as the server does', () => {
    expect(parseLegalCitationShape('Legea .1.234/2020')).toEqual({ actType: 'lege', actNumber: '1234', actYear: 2020 })
    expect(parseLegalCitationShape('Legea 1 . . 234/2020')).toEqual({ actType: 'lege', actNumber: '234', actYear: 2020 })
  })

  it.each(['Law 143/2012', 'Law No. 143/2012', 'LAW 143 / 2012'])('reads the English "%s" as a whole query only', (q) => {
    expect(parseExactCitation(q)).toEqual({ actType: 'lege', actNumber: '143', actYear: 2012 })
    expect(parseLegalCitationShape(q)).toBeNull()
  })

  it.each(['legea 3.99/2015', 'legea 227 din 8 brumar 2015', 'Law 143/2012 art. 9', 'Law on taxes 143/2012', '50/1991', 'Hotărârea Guvernului Republicii Moldova nr. 1/2016', 'Hotărârea Consiliului Local nr. 1/2016'])(
    '"%s" is not one citation',
    (q) => {
      expect(parseExactCitation(q)).toBeNull()
    },
  )

  it('reads a dotted abbreviation as its word in a longer text too', () => {
    expect(parseLegalCitationShape('O.U.G. nr. 57/2019 privind Codul administrativ')?.actType).toBe('oug')
    expect(parseLegalCitationShape('H.G.R. 1/2016')?.actType).toBe('hotarare')
    expect(parseExactCitation('H.G.R. 1/2016')).toBeNull()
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
