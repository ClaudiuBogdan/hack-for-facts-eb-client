import { describe, expect, it } from 'vitest'
import { HUB_CODES, HUB_CODES_SHOWN_FIRST, codeTextState, datedCount } from './legal-hub-codes'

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
  it('is dated when a canonical text is served, dated, and no newer form is held without text', () => {
    expect(codeTextState({ canonicalDocumentId: 'f238982', newerNotAvailable: 0, versionDate: '2026-05-08' })).toEqual({ kind: 'dated', date: '2026-05-08' })
  })

  it('is missing when a newer version exists that is not held, even with a canonical text', () => {
    expect(codeTextState({ canonicalDocumentId: 'f1', newerNotAvailable: 3, versionDate: '2020-01-01' })).toEqual({ kind: 'missing' })
    expect(codeTextState({ canonicalDocumentId: null, newerNotAvailable: 71, versionDate: null })).toEqual({ kind: 'missing' })
  })

  it('is missing when no text is served', () => {
    expect(codeTextState({ canonicalDocumentId: null, newerNotAvailable: 0, versionDate: null })).toEqual({ kind: 'missing' })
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
    // A newer form held without text, or no text here: the row is not linked, and the mark is not shown.
    expect(codeTextState({ canonicalDocumentId: 'f1', newerNotAvailable: 2, versionDate: '2026-05-08', newerOnPortal })).toEqual({ kind: 'missing' })
    expect(codeTextState({ canonicalDocumentId: null, newerNotAvailable: 0, versionDate: null, newerOnPortal })).toEqual({ kind: 'missing' })
  })

  it('is unknown when the act did not come back', () => {
    expect(codeTextState(null)).toEqual({ kind: 'unknown' })
    expect(codeTextState(undefined)).toEqual({ kind: 'unknown' })
  })
})

describe('datedCount', () => {
  it('counts only the dated ones', () => {
    expect(datedCount([{ kind: 'dated', date: '2026-01-01' }, { kind: 'missing' }, { kind: 'dated', date: '2025-01-01' }])).toBe(2)
  })

  it('claims no count while any state is unknown (Codex, round 1)', () => {
    expect(datedCount([{ kind: 'dated', date: '2026-01-01' }, { kind: 'unknown' }])).toBeNull()
  })
})
