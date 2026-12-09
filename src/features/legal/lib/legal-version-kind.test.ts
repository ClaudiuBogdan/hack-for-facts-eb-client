import { beforeEach, describe, expect, it, vi } from 'vitest'
import { versionKindLabel, versionName } from './legal-versions'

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

describe('the version kinds\' names', () => {
  beforeEach(() => {
    lookup.prefix = ''
  })

  it('say each kind in Romanian, as before', () => {
    expect(['original', 'corp', 'republicare', 'stub-header', 'consolidare'].map(versionKindLabel)).toEqual([
      'forma publicată',
      'corpul actului',
      'republicare',
      'antetul actului',
      'formă consolidată neoficială',
    ])
    expect(versionName('consolidare', '2026-05-08', 'ro')).toBe('8 mai 2026, formă consolidată neoficială')
  })

  it('show a kind without a name as served, and no object\'s own name', () => {
    expect(versionKindLabel('forma-noua')).toBe('forma-noua')
    expect(versionKindLabel('toString')).toBe('toString')
  })

  it('are asked of the catalogue each time they are read, in the page\'s language', () => {
    lookup.prefix = '[en] '
    expect(versionKindLabel('consolidare')).toBe('[en] formă consolidată neoficială')
    expect(versionName('original', '2008-03-13', 'en')).toBe('March 13, 2008, [en] forma publicată')
    expect(versionKindLabel('forma-noua')).toBe('forma-noua')
  })
})
