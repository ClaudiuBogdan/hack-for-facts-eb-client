import { describe, expect, it } from 'vitest'
import { inActView, inReadersLanguage, keepActView, leaveDay } from './link-language'

/** What a link takes along from the address it stands on. */
describe('links of the legislation pages', () => {
  const address = { lang: 'en', doc: 'f900011', nod: '1.10', de: '2026-05-19' }
  const written = (search: unknown) => (search as (previous: Readonly<Record<string, unknown>>) => unknown)(address)

  it('to another text of the act keep the language and the day, and nothing of the text left', () => {
    expect(keepActView(address)).toEqual({ lang: 'en', de: '2026-05-19' })
    expect(written(inActView({ doc: 'f900012' }))).toEqual({ doc: 'f900012', lang: 'en', de: '2026-05-19' })
    expect(keepActView({ doc: 'f900011' })).toEqual({})
  })

  it('that ask nothing more keep everything else', () => {
    expect(leaveDay(address)).toEqual({ lang: 'en', doc: 'f900011', nod: '1.10' })
  })

  it('to anywhere else keep the language alone: the day is one act’s', () => {
    expect(written(inReadersLanguage({ q: 'codul muncii' }))).toEqual({ q: 'codul muncii', lang: 'en' })
  })
})
