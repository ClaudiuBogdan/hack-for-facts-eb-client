import { describe, expect, it } from 'vitest'
import { ENTERPRISE_SECTIONS, enterpriseSections } from './enterprise-sections'

describe('enterpriseSections', () => {
  it('lists the bands in the owner’s order', () => {
    expect(enterpriseSections({ hasCompany: true, hasControl: true })).toEqual(['afacerea', 'bani', 'conducere', 'control', 'surse'])
    expect(ENTERPRISE_SECTIONS.map((section) => section.id)).toEqual(['afacerea', 'bani', 'conducere', 'control', 'surse'])
  })

  it('drops the control band with no authority', () => {
    expect(enterpriseSections({ hasCompany: true, hasControl: false })).toEqual(['afacerea', 'bani', 'conducere', 'surse'])
  })

  it('drops Afacerea with no company record', () => {
    expect(enterpriseSections({ hasCompany: false, hasControl: true })).toEqual(['bani', 'conducere', 'control', 'surse'])
  })
})
