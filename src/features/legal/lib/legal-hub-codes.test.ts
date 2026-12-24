import { describe, expect, it } from 'vitest'
import { HUB_CODES, HUB_CODES_SHOWN_FIRST, codeTextState, linkedCount, linksToActPage, olderForms, type ServedText } from './legal-hub-codes'

describe('the curated codes list', () => {
  it('holds the 16 acts the owner chose, each id once and numeric', () => {
    expect(HUB_CODES).toHaveLength(16)
    expect(new Set(HUB_CODES.map((code) => code.actId)).size).toBe(16)
    expect(HUB_CODES.every((code) => /^\d+$/.test(code.actId))).toBe(true)
  })

  it('shows the Constitution, civil, criminal, fiscal, labour and administrative codes first', () => {
    expect(HUB_CODES.slice(0, HUB_CODES_SHOWN_FIRST).map((code) => code.actId)).toEqual(['185829', '33629', '6753', '66150', '32323', '99147'])
  })

  it('uses the law acts for criminal procedure and customs from generation 6 (owner, 29 November 2026: WMKP)', () => {
    const ids = HUB_CODES.map((code) => code.actId)
    expect(ids).toContain('25374')
    expect(ids).toContain('207202')
    expect(ids).not.toContain('25377')
    expect(ids).not.toContain('207198')
  })
})

describe('codeTextState', () => {
  it('is dated when a canonical text is served and dated', () => {
    expect(codeTextState({ canonicalDocumentId: 'f238982', newerNotAvailable: 0, versionDate: '2026-05-08' })).toEqual({ kind: 'dated', date: '2026-05-08' })
  })

  it('is dated when the canonical text is current though a same-day form has no text (the server counts those too)', () => {
    expect(codeTextState({ canonicalDocumentId: 'f1', newerNotAvailable: 3, versionDate: '2020-01-01' })).toEqual({ kind: 'dated', date: '2020-01-01' })
  })

  it('is missing when no text is served, and no older form is named', () => {
    expect(codeTextState({ canonicalDocumentId: null, newerNotAvailable: 0, versionDate: null })).toEqual({ kind: 'missing' })
    expect(codeTextState({ canonicalDocumentId: null, newerNotAvailable: 71, versionDate: null })).toEqual({ kind: 'missing' })
  })

  it('is older when the latest form has no text and the page shows the newest one that has (owner, 13 December 2026: "Link all 16")', () => {
    const served: ServedText = { canonicalDocumentId: null, newerNotAvailable: 4, versionDate: null, latestReadableDocumentId: 'f238982' }
    expect(codeTextState(served, '2026-05-08')).toEqual({ kind: 'older', date: '2026-05-08' })
    // Its date not read (yet, or the read failed): still older, without a date.
    expect(codeTextState(served)).toEqual({ kind: 'older', date: null })
    expect(codeTextState(served, null)).toEqual({ kind: 'older', date: null })
  })

  it('dates only an older form with the date given for it, never a current one', () => {
    expect(codeTextState({ canonicalDocumentId: 'f238982', newerNotAvailable: 0, versionDate: '2026-05-08' }, '2020-01-01')).toEqual({ kind: 'dated', date: '2026-05-08' })
    expect(codeTextState({ canonicalDocumentId: null, newerNotAvailable: 0, versionDate: null }, '2020-01-01')).toEqual({ kind: 'missing' })
  })

  it('is missing when a dated form has no document id (Codex, round 2)', () => {
    expect(codeTextState({ canonicalDocumentId: null, newerNotAvailable: 0, versionDate: '2026-05-08' })).toEqual({ kind: 'missing' })
  })

  it('never dates a text without its day', () => {
    expect(codeTextState({ canonicalDocumentId: 'f1', newerNotAvailable: 0, versionDate: null })).toEqual({ kind: 'missing' })
  })

  it("carries the Portal's newer versions on a dated text only (owner, 9 December 2026; as the act page, legislation-prod)", () => {
    const newerOnPortal = { date: '2026-08-08' }
    expect(codeTextState({ canonicalDocumentId: 'f238982', newerNotAvailable: 0, versionDate: '2026-05-08', newerOnPortal })).toEqual({
      kind: 'dated',
      date: '2026-05-08',
      newerOnPortal,
    })
    expect(codeTextState({ canonicalDocumentId: 'f238982', newerNotAvailable: 0, versionDate: '2026-05-08', newerOnPortal: { date: null } })).toEqual({
      kind: 'dated',
      date: '2026-05-08',
      newerOnPortal: { date: null },
    })
    // A newer form held without text, or no text here: the mark is not shown.
    expect(codeTextState({ canonicalDocumentId: null, newerNotAvailable: 2, versionDate: null, latestReadableDocumentId: 'f1', newerOnPortal }, '2026-05-08')).toEqual({
      kind: 'older',
      date: '2026-05-08',
    })
    expect(codeTextState({ canonicalDocumentId: null, newerNotAvailable: 0, versionDate: null, newerOnPortal })).toEqual({ kind: 'missing' })
  })

  it('is unknown when the act did not come back', () => {
    expect(codeTextState(null)).toEqual({ kind: 'unknown' })
    expect(codeTextState(undefined)).toEqual({ kind: 'unknown' })
  })
})

describe('linksToActPage', () => {
  it('links a dated and an older text, never a missing or unknown one', () => {
    expect(linksToActPage({ kind: 'dated', date: '2026-01-01' })).toBe(true)
    expect(linksToActPage({ kind: 'older', date: null })).toBe(true)
    expect(linksToActPage({ kind: 'missing' })).toBe(false)
    expect(linksToActPage({ kind: 'unknown' })).toBe(false)
    expect(linksToActPage(null)).toBe(false)
  })
})

describe('linkedCount', () => {
  it('counts the linked ones: the dated and the older', () => {
    expect(linkedCount([{ kind: 'dated', date: '2026-01-01' }, { kind: 'missing' }, { kind: 'older', date: null }, { kind: 'dated', date: '2025-01-01' }])).toBe(3)
  })

  it('claims no count while any state is unknown (Codex, round 1)', () => {
    expect(linkedCount([{ kind: 'dated', date: '2026-01-01' }, { kind: 'unknown' }])).toBeNull()
  })
})

describe('olderForms', () => {
  it('names, in the band order, each act whose page shows an older form, and only those', () => {
    const served = new Map<string, ServedText | null>([
      ['99147', { canonicalDocumentId: null, newerNotAvailable: 7, versionDate: null, latestReadableDocumentId: 'f247059' }],
      ['33629', { canonicalDocumentId: 'f274736', newerNotAvailable: 0, versionDate: '2026-05-03' }],
      ['66150', { canonicalDocumentId: null, newerNotAvailable: 4, versionDate: null, latestReadableDocumentId: 'f238982' }],
      ['6753', null],
    ])
    expect(olderForms(served)).toEqual([
      { actId: '66150', documentId: 'f238982' },
      { actId: '99147', documentId: 'f247059' },
    ])
  })

  it('names none when every act is current (production, 13 December 2026)', () => {
    expect(olderForms(new Map([['33629', { canonicalDocumentId: 'f274736', newerNotAvailable: 0, versionDate: '2026-05-03' }]]))).toEqual([])
  })
})

describe('what each named act is served as', () => {
  it('pairs every id with the citation the layer serves for it (dev API, 23 December 2026)', () => {
    // Written out: a wrong number in the list only takes the name away, so nothing else would tell.
    expect(HUB_CODES.map((code) => `${code.actId} ${code.servedAs}`)).toEqual([
      '185829 Doc nr. 47355',
      '33629 Legea nr. 287/2009',
      '6753 Legea nr. 286/2009',
      '66150 Legea nr. 227/2015',
      '32323 Legea nr. 53/2003',
      '99147 OUG nr. 57/2019',
      '25405 Legea nr. 134/2010',
      '25374 Legea nr. 135/2010',
      '65111 Legea nr. 207/2015',
      '207202 Legea nr. 86/2006',
      '157642 Legea nr. 331/2024',
      '56661 Legea nr. 85/2014',
      '179881 OUG nr. 195/2002',
      '140146 Legea nr. 198/2023',
      '140148 Legea nr. 199/2023',
      '195373 Legea nr. 554/2004',
    ])
  })
})
