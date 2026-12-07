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
