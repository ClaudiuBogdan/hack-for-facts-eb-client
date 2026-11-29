import { describe, expect, it } from 'vitest'
import { CODES, CODES_SHOWN_FIRST, codeTextState, currentCount } from './codes.model'

describe('the curated codes list', () => {
  it('holds the 16 acts the owner chose, each id once', () => {
    expect(CODES).toHaveLength(16)
    expect(new Set(CODES.map((code) => code.actId)).size).toBe(16)
  })

  it('shows the Constitution, civil, penal, fiscal, labour and administrative codes first', () => {
    expect(CODES.slice(0, CODES_SHOWN_FIRST).map((code) => code.actId)).toEqual(['185829', '33629', '6753', '66150', '32323', '99147'])
  })
})

describe('codeTextState', () => {
  it('is current when a canonical text is served and no newer version is missing', () => {
    expect(codeTextState({ canonicalDocumentId: 'f238982', newerNotAvailable: 0, versionDate: '2026-05-08' })).toEqual({ kind: 'current', date: '2026-05-08' })
  })

  it('is missing when a newer version exists that is not held, even with a canonical text', () => {
    expect(codeTextState({ canonicalDocumentId: 'f1', newerNotAvailable: 3, versionDate: '2020-01-01' })).toEqual({ kind: 'missing' })
    expect(codeTextState({ canonicalDocumentId: null, newerNotAvailable: 71, versionDate: null })).toEqual({ kind: 'missing' })
  })

  it('is missing when no text is served', () => {
    expect(codeTextState({ canonicalDocumentId: null, newerNotAvailable: 0, versionDate: null })).toEqual({ kind: 'missing' })
  })

  it('is unknown when the act did not come back', () => {
    expect(codeTextState(null)).toEqual({ kind: 'unknown' })
  })

  it('never calls a text current without its date', () => {
    expect(codeTextState({ canonicalDocumentId: 'f1', newerNotAvailable: 0, versionDate: null })).toEqual({ kind: 'missing' })
  })
})

describe('currentCount', () => {
  it('counts only the current ones', () => {
    expect(currentCount([{ kind: 'current', date: '2026-01-01' }, { kind: 'missing' }, { kind: 'unknown' }, { kind: 'current', date: '2025-01-01' }])).toBe(2)
  })
})
