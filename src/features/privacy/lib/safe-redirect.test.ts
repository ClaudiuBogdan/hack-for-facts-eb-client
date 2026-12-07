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
    // Dates, ranges and separate CUIs stay as they are.
    expect(sanitizeRedirect('/alegeri/ro:prezidentiale:2025:2025-05-04')).toBe('/alegeri/ro:prezidentiale:2025:2025-05-04')
    expect(sanitizeRedirect('/entities/group/4305857/4267117?din=2016&pana=2025')).toBe('/entities/group/4305857/4267117?din=2016&pana=2025')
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
