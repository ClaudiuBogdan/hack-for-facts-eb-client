import { describe, expect, it } from 'vitest'
import { sanitizeRedirect } from './safe-redirect'

describe('sanitizeRedirect', () => {
  it('keeps same-origin paths, query and hash', () => {
    expect(sanitizeRedirect('/charts')).toBe('/charts')
    expect(sanitizeRedirect('/achizitii?an=2025#top')).toBe('/achizitii?an=2025#top')
    expect(sanitizeRedirect('/')).toBe('/')
  })

  it('refuses anything that could leave the origin', () => {
    expect(sanitizeRedirect('//evil.example/path')).toBeUndefined()
    expect(sanitizeRedirect('/\\evil.example/path')).toBeUndefined()
    expect(sanitizeRedirect('https://evil.example')).toBeUndefined()
    expect(sanitizeRedirect('javascript:alert(1)')).toBeUndefined()
    expect(sanitizeRedirect('charts')).toBeUndefined()
    expect(sanitizeRedirect(42)).toBeUndefined()
    expect(sanitizeRedirect(undefined)).toBeUndefined()
  })

  it('refuses an address holding a personal code (PRJ-DMHY, CSEO-033)', () => {
    const elevenDigits = ['12345', '678901'].join('')
    expect(sanitizeRedirect(`/companies/${elevenDigits}`)).toBeUndefined()
    expect(sanitizeRedirect(`/search?q=${elevenDigits}`)).toBeUndefined()
    // A CUI has at most ten.
    expect(sanitizeRedirect('/entities/1234567890')).toBe('/entities/1234567890')
  })

  it('refuses a personal code however it is spelled: encoded twice, or written with separators (Codex review)', () => {
    const [birth, serial] = ['599010', '1401234']
    // `%2531…` decodes to `%31…`, then to `1…`: the router decodes the query again on the way back.
    expect(sanitizeRedirect(`/?ref=${birth}%25${['3', '1', serial.slice(1)].join('')}`)).toBeUndefined()
    expect(sanitizeRedirect(`/?q=${birth}-${serial}`)).toBeUndefined()
    expect(sanitizeRedirect(`/?q=${birth}+${serial}`)).toBeUndefined()
    expect(sanitizeRedirect(`/?q=${birth}%20${serial}`)).toBeUndefined()
    expect(sanitizeRedirect(`/search/${birth}.${serial}`)).toBeUndefined()
    // Still encoded after three rounds: not read to the end, so refused.
    expect(sanitizeRedirect('/?q=%2525252531')).toBeUndefined()
    // Dates, ranges, INS codes and a group's CUIs (the group route joins them with dashes) stay as they are.
    expect(sanitizeRedirect('/alegeri/ro:prezidentiale:2025:2025-05-04')).toBe('/alegeri/ro:prezidentiale:2025:2025-05-04')
    expect(sanitizeRedirect('/entities/group/4267117-4505359?din=2016&pana=2025')).toBe('/entities/group/4267117-4505359?din=2016&pana=2025')
    expect(sanitizeRedirect('/ins/seturi/POP107D?teritoriu=siruta%3A65342')).toBe('/ins/seturi/POP107D?teritoriu=siruta%3A65342')
  })

  it('reads each query value on its own, so one value cannot hide a code in another (Codex review, round 2)', () => {
    const [birth, serial] = ['599010', '1401234']
    expect(sanitizeRedirect(`/?label=%25&ref=${birth}%25${['3', '1', serial.slice(1)].join('')}`)).toBeUndefined()
    // A lone percent sign of its own is no code.
    expect(sanitizeRedirect('/?label=%25')).toBe('/?label=%25')
  })

  it('refuses a code in a query key, and one written with more separators than a code has (security review)', () => {
    const [birth, serial] = ['599010', '1401234']
    expect(sanitizeRedirect(`/?${birth}${serial}=1`)).toBeUndefined()
    expect(sanitizeRedirect(`/?${birth}-${serial}=1`)).toBeUndefined()
    expect(sanitizeRedirect(`/?q=${birth}-${serial}-5`)).toBeUndefined()
    expect(sanitizeRedirect(`/?q=1-${birth}-${serial}`)).toBeUndefined()
    expect(sanitizeRedirect(`/#${birth}-${serial}`)).toBeUndefined()
    // Only the group route's segment of CUIs is read dash-piece by dash-piece.
    expect(sanitizeRedirect(`/companies/${birth}-${serial}`)).toBeUndefined()
    expect(sanitizeRedirect('/entities/group/4267117-4505359-4305857')).toBe('/entities/group/4267117-4505359-4305857')
  })

  it('refuses a value the app’s search codec writes out as a personal code (Codex review, round 2)', () => {
    // `59901014e5` is read as a number, and written back as thirteen digits.
    expect(sanitizeRedirect(`/?q=${'59901014'}e5`)).toBeUndefined()
  })

  it('refuses the settings page however its path is written, and a path that normalises to another host', () => {
    expect(sanitizeRedirect('/%63ookies')).toBeUndefined()
    expect(sanitizeRedirect('/.//evil.example/path')).toBeUndefined()
  })

  it('refuses the settings page itself, so it never nests in its own way back', () => {
    expect(sanitizeRedirect('/cookies')).toBeUndefined()
    expect(sanitizeRedirect('/cookies/')).toBeUndefined()
    expect(sanitizeRedirect('/Cookies?redirect=%2Fachizitii')).toBeUndefined()
    expect(sanitizeRedirect('/cookies#top')).toBeUndefined()
    expect(sanitizeRedirect('/cookie-policy')).toBe('/cookie-policy')
  })

  it('returns a path the router can parse', () => {
    expect(sanitizeRedirect('/\\[')).toBeUndefined()
    expect(sanitizeRedirect('/a b')).toBe('/a%20b')
  })
})
