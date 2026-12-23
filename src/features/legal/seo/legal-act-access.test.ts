import { describe, expect, it } from 'vitest'
import { INDEXED_REASONS, legalActAccess, withinMs } from './legal-act-access'

/**
 * What the server's per-act signal lets the page publish (legislation-plan.md §12; the owner's "Only person-marked",
 * 4 Dec 2026; personal-data's conditions the same day): noindex only for a person marker, a failed read or a reason
 * this build does not know; the subject only for an OPEN act, from the API's field.
 */
describe('legalActAccess', () => {
  it('pins every reason that keeps an act indexed: a new value fails here until it is reviewed', () => {
    expect([...INDEXED_REASONS].sort()).toEqual(['COURT', 'INDIVIDUAL', 'LEGACY_SOURCE', 'NOT_PLACED', 'OPEN', 'OTHER_GROUP', 'UNPLACED', 'WEAK'])
  })

  it('opens an OPEN act, with its subject as served', () => {
    expect(legalActAccess({ indexing: 'OPEN', indexingReason: 'OPEN', subject: 'privind Codul penal' })).toEqual({ indexable: true, open: true, subject: 'privind Codul penal' })
    expect(legalActAccess({ indexing: 'OPEN', indexingReason: 'OPEN', subject: null })).toEqual({ indexable: true, open: true, subject: null })
  })

  it('keeps a category-closed act indexed, as today, but with no subject even if one came back', () => {
    for (const reason of ['INDIVIDUAL', 'COURT', 'WEAK', 'UNPLACED', 'OTHER_GROUP', 'NOT_PLACED', 'LEGACY_SOURCE']) {
      expect(legalActAccess({ indexing: 'CLOSED', indexingReason: reason, subject: 'privind ceva' })).toEqual({ indexable: true, open: false, subject: null })
    }
  })

  it('closes an act whose facts are left out because several acts share its number (23 December 2026)', () => {
    expect(legalActAccess({ indexing: 'CLOSED', indexingReason: 'SEVERAL_ACTS', subject: null })).toEqual({ indexable: false, open: false, subject: null })
  })

  it('closes a person-marked act to indexing', () => {
    expect(legalActAccess({ indexing: 'CLOSED', indexingReason: 'PERSON_MARKER', subject: null })).toEqual({ indexable: false, open: false, subject: null })
  })

  it('fails closed on a failed read, a missing reason, an unknown reason, or the two fields disagreeing', () => {
    const closed = { indexable: false, open: false, subject: null }
    expect(legalActAccess(null)).toEqual(closed)
    expect(legalActAccess({ indexing: null, indexingReason: null, subject: null })).toEqual(closed)
    expect(legalActAccess({ indexing: 'OPEN', indexingReason: null, subject: 'privind x' })).toEqual(closed)
    expect(legalActAccess({ indexing: 'CLOSED', indexingReason: 'SOMETHING_NEW', subject: null })).toEqual(closed)
    expect(legalActAccess({ indexing: 'OPEN', indexingReason: 'INDIVIDUAL', subject: 'privind x' })).toEqual(closed)
    expect(legalActAccess({ indexing: 'CLOSED', indexingReason: 'OPEN', subject: 'privind x' })).toEqual(closed)
  })

  it('takes no subject with a run of 11 or more digits, or an empty one (the client is the second line)', () => {
    expect(legalActAccess({ indexing: 'OPEN', indexingReason: 'OPEN', subject: 'privind 12345678901' }).subject).toBeNull()
    expect(legalActAccess({ indexing: 'OPEN', indexingReason: 'OPEN', subject: '   ' }).subject).toBeNull()
    expect(legalActAccess({ indexing: 'OPEN', indexingReason: 'OPEN', subject: '  privind finanțele publice ' }).subject).toBe('privind finanțele publice')
  })
})

describe('legalActAccess, review round 1', () => {
  const closed = { indexable: false, open: false, subject: null }

  it('indexes only a signal whose two fields agree: OPEN with OPEN, CLOSED with a category reason', () => {
    expect(legalActAccess({ indexing: null, indexingReason: 'COURT', subject: null })).toEqual(closed)
    expect(legalActAccess({ indexing: 'WEIRD', indexingReason: 'COURT', subject: null })).toEqual(closed)
    expect(legalActAccess({ indexing: 'OPEN', indexingReason: 'INDIVIDUAL', subject: 'privind x' })).toEqual(closed)
    expect(legalActAccess({ indexing: 'CLOSED', indexingReason: 'COURT', subject: null })).toEqual({ indexable: true, open: false, subject: null })
  })

  it('reads a subject without invisible format characters, so a split digit run is still caught', () => {
    expect(legalActAccess({ indexing: 'OPEN', indexingReason: 'OPEN', subject: 'privind 1234\u200b5678901' }).subject).toBeNull()
    expect(legalActAccess({ indexing: 'OPEN', indexingReason: 'OPEN', subject: 'privind\u200b Codul\u00ad penal' }).subject).toBe('privind Codul penal')
  })

  it('drops the footnote mark a served subject ends with, and only there', () => {
    const subjectOf = (subject: string) => legalActAccess({ indexing: 'OPEN', indexingReason: 'OPEN', subject }).subject
    expect(subjectOf('privind Codul de procedură civilă**)')).toBe('privind Codul de procedură civilă')
    expect(subjectOf('Codul muncii*)')).toBe('Codul muncii')
    expect(subjectOf('privind circulația pe drumurile publice ***')).toBe('privind circulația pe drumurile publice')
    expect(subjectOf('privind unele măsuri (republicată)')).toBe('privind unele măsuri (republicată)')
    expect(subjectOf('privind unele măsuri (republicată*)')).toBe('privind unele măsuri (republicată)')
    expect(subjectOf('pentru modificarea art. 5*) din Legea nr. 1/2000')).toBe('pentru modificarea art. 5*) din Legea nr. 1/2000')
  })

  it('takes a subject that is only a citation for none: it says nothing the name does not', () => {
    const subjectOf = (subject: string) => legalActAccess({ indexing: 'OPEN', indexingReason: 'OPEN', subject })
    for (const bare of ['(Legea nr. 287/2009**)', 'Legea nr. 287/2009', '( Legea nr. 227/2015 )', '(OUG nr. 57/2019)', 'Hotărârea Guvernului nr. 1.156/2013', 'Ordonanța de urgență a Guvernului nr. 57/2019', 'HG nr. 171/2000', 'Decretul nr. 5/1990']) {
      expect(subjectOf(bare), bare).toEqual({ indexable: true, open: true, subject: null })
    }
    for (const said of ['Legea educației naționale nr. 1/2011', '(Legea bugetului de stat nr. 5/2000)', 'Hotărârea pentru aprobarea normelor nr. 5/2000']) expect(subjectOf(said).subject, said).toBe(said)
    expect(subjectOf('pentru aprobarea Legii nr. 287/2009').subject).toBe('pentru aprobarea Legii nr. 287/2009')
    expect(subjectOf('privind Legea nr. 5/1990').subject).toBe('privind Legea nr. 5/1990')
  })

  it('reads a subject on one line, whatever breaks the source has', () => {
    expect(legalActAccess({ indexing: 'OPEN', indexingReason: 'OPEN', subject: ' privind  Codul\r\n\tpenal ' }).subject).toBe('privind Codul penal')
  })
})

describe('withinMs', () => {
  it('settles with the value in time, with null after the deadline or on a failure, and never rejects', async () => {
    await expect(withinMs(Promise.resolve(3), 50)).resolves.toBe(3)
    await expect(withinMs(new Promise(() => undefined), 10)).resolves.toBeNull()
    await expect(withinMs(Promise.reject(new Error('chunk failed')), 50)).resolves.toBeNull()
  })
})

