import { describe, expect, it } from 'vitest'
import { studiesAliasTarget } from './studies.$'

const target = (href: string, searchStr = '') => studiesAliasTarget({ href: `${href}${searchStr}`, searchStr })

describe('/studies alias', () => {
  it('sends the section and its pages to the same path under /studii', () => {
    expect(target('/studies')).toBe('/studii')
    expect(target('/studies/')).toBe('/studii')
    expect(target('/studies/populatia-si-mobilitatea-romaniei')).toBe('/studii/populatia-si-mobilitatea-romaniei')
    expect(target('/studies/populatia-si-mobilitatea-romaniei/metodologie')).toBe('/studii/populatia-si-mobilitatea-romaniei/metodologie')
  })

  it('keeps the query', () => {
    expect(target('/studies/populatia-si-mobilitatea-romaniei', '?lang=en')).toBe('/studii/populatia-si-mobilitatea-romaniei?lang=en')
  })

  it('keeps encoded delimiters encoded, so a segment cannot become a path or a query', () => {
    expect(target('/studies/a%2F%2Fevil.example')).toBe('/studii/a%2F%2Fevil.example')
    expect(target('/studies/a%3Fx%3D1')).toBe('/studii/a%3Fx%3D1')
    expect(target('/studies/%2F%2Fevil.example')).toBe('/studii/%2F%2Fevil.example')
  })

  it('drops the alias segment in any spelling the router matched', () => {
    expect(target('/STUDIES/x')).toBe('/studii/x')
    expect(target('/stud%69es/x')).toBe('/studii/x')
  })

  it('stays on this site for a path that starts with slashes', () => {
    expect(target('/studies//evil.example')).toBe('/studii//evil.example')
  })
})
