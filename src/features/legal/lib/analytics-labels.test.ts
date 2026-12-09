import { beforeEach, describe, expect, it, vi } from 'vitest'
import { familyLabel, groupLabel, kindLabel, labelOf, linkKindLabel, linkNoteLabel, typeBandLabel, typeLabel, versionsLabel, VERSIONS_BANDS } from './analytics-labels'

// the catalogue's lookup, as the page's language makes it: a test can stand in for the English one
const { lookup } = vi.hoisted(() => ({ lookup: { prefix: '' } }))
vi.mock('@lingui/core', async (importOriginal) => {
  const core = await importOriginal<typeof import('@lingui/core')>()
  return {
    ...core,
    i18n: {
      ...core.i18n,
      _: (message: string | { readonly message?: string; readonly id?: string }) =>
        `${lookup.prefix}${typeof message === 'string' ? message : (message.message ?? message.id ?? '')}`,
    },
  }
})

describe('the value labels', () => {
  beforeEach(() => {
    lookup.prefix = ''
  })

  it('say each value in Romanian, as before', () => {
    expect(groupLabel('rule-making')).toBe('stabilesc reguli')
    expect(kindLabel('new_rules')).toBe('reguli noi')
    expect(typeLabel('lege')).toBe('legi')
    expect(familyLabel('ministere')).toBe('ministere')
    expect(VERSIONS_BANDS.map(versionsLabel)).toEqual(['fără versiuni listate', '1–2 versiuni listate', '3–9 versiuni listate', '10 sau mai multe'])
    expect(typeBandLabel('legi_ordonante')).toBe('legi și ordonanțe')
    expect(linkKindLabel('amends')).toBe('modifică')
    expect(linkNoteLabel('resolved')).toBe('act găsit')
  })

  it('have no label for a key the layer brings before its label does, and none for an object\'s own names', () => {
    expect(groupLabel('a-new-group')).toBeUndefined()
    expect(typeLabel('toString')).toBeUndefined()
    expect(versionsLabel(7)).toBeUndefined()
    expect(labelOf(groupLabel, 'a-new-group', 'neîncadrate')).toBe('a-new-group')
    expect(labelOf(groupLabel, null, 'neîncadrate')).toBe('neîncadrate')
  })

  it('are asked of the catalogue each time they are read, in the page\'s language', () => {
    lookup.prefix = '[en] '
    expect(groupLabel('rule-making')).toBe('[en] stabilesc reguli')
    expect(familyLabel('ministere')).toBe('[en] ministere')
    expect(versionsLabel(3)).toBe('[en] 10 sau mai multe')
    expect(labelOf(typeLabel, 'lege', '')).toBe('[en] legi')
    lookup.prefix = ''
    expect(groupLabel('rule-making')).toBe('stabilesc reguli')
  })
})
