import { describe, expect, it } from 'vitest'
import { splitValueUnit } from './map-viewer-value-unit'

describe('splitValueUnit', () => {
  it('splits the unit the formatter puts last', () => {
    expect(splitValueUnit('45,94 mil. RON', 'RON')).toEqual({ number: '45,94 mil.', unit: 'RON' })
    expect(splitValueUnit('1.234 loc.', 'loc.')).toEqual({ number: '1.234', unit: 'loc.' })
    expect(splitValueUnit('12 RON/capita', 'RON/capita')).toEqual({ number: '12', unit: 'RON/capita' })
  })

  it('keeps the text whole without a unit, with a percent, or with the unit first', () => {
    expect(splitValueUnit('1,2 mii', undefined)).toEqual({ number: '1,2 mii', unit: undefined })
    expect(splitValueUnit('12%', '%')).toEqual({ number: '12%', unit: undefined })
    expect(splitValueUnit('RON 45.94M', 'RON')).toEqual({ number: 'RON 45.94M', unit: undefined })
  })
})
