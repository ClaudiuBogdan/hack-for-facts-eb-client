import { describe, expect, it } from 'vitest'
import { PARLIAMENT_LIST_SECTIONS, parliamentSectionOfPath } from './parliament-sections'

describe('parliament sections', () => {
  it('gives each list its own address, in the bar’s order', () => {
    expect(PARLIAMENT_LIST_SECTIONS.map((section) => section.path)).toEqual([
      '/parlament/voturi',
      '/parlament/stenograme',
      '/parlament/proiecte',
      '/parlament/grupuri',
      '/parlament/comisii',
      '/parlament/agenda',
    ])
  })

  it('reads the section of an address, a trailing slash included, and none for a record page', () => {
    expect(parliamentSectionOfPath('/parlament')).toBe('principal')
    expect(parliamentSectionOfPath('/parlament/')).toBe('principal')
    expect(parliamentSectionOfPath('/parlament/grupuri')).toBe('grupuri')
    expect(parliamentSectionOfPath('/parlament/agenda/')).toBe('agenda')
    expect(parliamentSectionOfPath('/parlament/voturi/camera/123')).toBeUndefined()
    expect(parliamentSectionOfPath('/parlament/grupuri/pnl-camera')).toBeUndefined()
    expect(parliamentSectionOfPath('/')).toBeUndefined()
  })
})
