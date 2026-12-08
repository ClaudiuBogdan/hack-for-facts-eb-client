import { describe, expect, it } from 'vitest'
import { ageParts, formatCount, fullDate, isUntitledMap, whenParts } from './maps-format'

const now = Date.parse('2026-12-08T16:00:00Z')

describe('whenParts', () => {
  it('says today and yesterday in Bucharest time, no seconds', () => {
    expect(whenParts({ iso: '2026-12-08T12:10:00Z', now, locale: 'ro' })).toEqual({ kind: 'today', time: '14:10' })
    expect(whenParts({ iso: '2026-12-07T08:40:00Z', now, locale: 'ro' })).toEqual({ kind: 'yesterday', time: '10:40' })
    expect(whenParts({ iso: '2026-12-02T17:05:00Z', now, locale: 'ro' })).toEqual({ kind: 'date', date: '2 dec.' })
    expect(whenParts({ iso: '2025-10-14T09:03:00Z', now, locale: 'ro' })).toEqual({ kind: 'date', date: '14 oct. 2025' })
  })

  it('takes the day from Bucharest, not from UTC', () => {
    // 22:30 UTC on 7 December is 00:30 on 8 December in Bucharest.
    expect(whenParts({ iso: '2026-12-07T22:30:00Z', now, locale: 'ro' })).toEqual({ kind: 'today', time: '00:30' })
    // 23:30 UTC on 31 December 2025 is already 2026 in Bucharest: no year.
    expect(whenParts({ iso: '2025-12-31T23:30:00Z', now, locale: 'ro' })).toEqual({ kind: 'date', date: '1 ian.' })
  })

  it('writes the date in the reader’s language', () => {
    expect(whenParts({ iso: '2026-12-02T17:05:00Z', now, locale: 'en' })).toEqual({ kind: 'date', date: '2 Dec' })
    expect(whenParts({ iso: '2026-12-08T12:10:00Z', now, locale: 'en' })).toEqual({ kind: 'today', time: '14:10' })
  })

  it('gives a malformed date as no date, without throwing', () => {
    expect(whenParts({ iso: 'not a date', now, locale: 'ro' })).toEqual({ kind: 'date', date: '' })
    expect(fullDate({ iso: 'not a date', locale: 'ro' })).toBe('')
  })
})

describe('fullDate', () => {
  it('gives the whole date and the time, in Bucharest', () => {
    const full = fullDate({ iso: '2026-12-08T12:10:00Z', locale: 'ro' })
    expect(full).toContain('8 decembrie 2026')
    expect(full).toContain('14:10')
  })
})

describe('ageParts', () => {
  it('counts minutes, then hours, then falls back to the date', () => {
    expect(ageParts({ iso: '2026-12-08T15:59:40Z', now, locale: 'ro' })).toEqual({ kind: 'now' })
    expect(ageParts({ iso: '2026-12-08T15:58:00Z', now, locale: 'ro' })).toEqual({ kind: 'minutes', count: 2 })
    expect(ageParts({ iso: '2026-12-08T13:00:00Z', now, locale: 'ro' })).toEqual({ kind: 'hours', count: 3 })
    expect(ageParts({ iso: '2026-12-02T17:05:00Z', now, locale: 'ro' })).toEqual({ kind: 'when', when: { kind: 'date', date: '2 dec.' } })
  })
})

describe('formatCount', () => {
  it('formats counts in the reader’s locale', () => {
    expect(formatCount({ value: 3186, locale: 'ro' })).toBe('3.186')
    expect(formatCount({ value: 3186, locale: 'en' })).toBe('3,186')
  })
})

describe('isUntitledMap', () => {
  it('treats the server default as untitled', () => {
    expect(isUntitledMap('Untitled map')).toBe(true)
    expect(isUntitledMap(' ')).toBe(true)
    expect(isUntitledMap('')).toBe(true)
    expect(isUntitledMap('Plăți pe locuitor')).toBe(false)
  })
})
