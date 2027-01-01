import { describe, expect, it } from 'vitest'
import { getMeasureDisplayLabel, getMeasureOptions, getMeasureTitle } from './allocations'

describe('PNRR measure names', () => {
  it('labels education measure filters instead of falling back to raw keys', () => {
    expect(getMeasureDisplayLabel('C15.I18.grant')).toContain(
      'Programul de formare și îndrumare pentru managerii și inspectorii școlari',
    )
  })

  it('offers every measure of the list, in order, and one without a name by its code', () => {
    const options = getMeasureOptions(['C15.I13.loan', 'C4.I5.loan', 'C15.I2.grant', 'C15.I13.grant', 'C4.I5.grant'])

    expect(options.map((option) => option.value)).toEqual([
      'C4.I5.grant',
      'C4.I5.loan',
      'C15.I2.grant',
      'C15.I13.grant',
      'C15.I13.loan',
    ])
    expect(options[0].label).toBe('C4.I5.grant')
    expect(options[4].label).toMatch(/^C15\.I13\.loan — I13\. /)
  })

  it.each([
    ['C5.I4.grant', 'I4. Economie circulară și creșterea eficienței energetice a clădirilor istorice'],
    ['C12.I4.grant', 'I4. Modernizarea asistenței medicale de urgență'],
    ['C15.I10.loan', 'I10. Dezvoltarea rețelei de școli verzi și achiziționarea de microbuze verzi'],
    ['C16.I10.grant', 'I10. Asigurarea eficienței energetice în sectorul industrial'],
    [
      'C16.R1.grant',
      'R1. Crearea unui cadru juridic pentru utilizarea terenurilor aflate în proprietatea statului ca zone de accelerare pentru investițiile în sursele regenerabile de energie',
    ],
  ])('names %s, by the other funding source where only that one is listed', (key, title) => {
    const [component, measure] = key.split('.')

    expect(getMeasureDisplayLabel(key)).toBe(`${key} — ${title}`)
    expect(getMeasureTitle(component, measure)).toBe(title)
  })

  it('has no title for a measure it does not know', () => {
    expect(getMeasureTitle('C4', 'I5')).toBeNull()
  })
})
