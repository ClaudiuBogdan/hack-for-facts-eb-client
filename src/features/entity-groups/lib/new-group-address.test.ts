import { describe, expect, it } from 'vitest'

import { parseAppSearch, stringifyAppSearch } from '@/lib/router-search-codec'
import { addCodes, createDraft, memberCuis, renameDraft } from './group-draft'
import { draftSearch, keepLanguage, readDraftAddress } from './new-group-address'
import { newGroupSearchSchema } from './new-group-search'

/** The address as the router reads it, then as the page does. */
const read = (address: string) => readDraftAddress(newGroupSearchSchema.parse(parseAppSearch(address)))

describe('draftSearch', () => {
  it('writes the codes sorted and dashed, the name cleaned, and every other key as it was', () => {
    const draft = renameDraft(createDraft({ cuis: ['4485391', '4305857'] }), '  Zona   Cluj ')
    expect(draftSearch({ lang: 'en', cuis: 'abc' }, draft)).toEqual({ lang: 'en', cuis: '4305857-4485391', name: 'Zona Cluj' })
  })

  it('writes a key that leaves as undefined, or the root’s copy brings it back', () => {
    const search = draftSearch({ cuis: '4305857', name: 'Zona' }, createDraft())
    expect(search).toHaveProperty('cuis', undefined)
    expect(search).toHaveProperty('name', undefined)
  })

  it('writes one code without quotes, and reads it back', () => {
    const address = stringifyAppSearch(draftSearch({}, createDraft({ cuis: ['4485391'] })))
    expect(address).toBe('?cuis=4485391')
    expect(read(address)).toEqual({ cuis: ['4485391'], name: '' })
  })

  it('never writes a refused number', () => {
    const draft = addCodes(createDraft(), { cuis: ['4305857', '4485391'], refused: ['12345678901'] })
    expect(JSON.stringify(draftSearch({}, draft))).not.toContain('12345678901')
  })

  it.each(['Zona Cluj', '2e3', '2024', 'true', '"Zona"', 'A & B = C'])('gives the name %s back after the address', (name) => {
    const draft = renameDraft(createDraft({ cuis: ['4305857'] }), name)
    const address = read(stringifyAppSearch(draftSearch({}, draft)))
    expect(address).toEqual({ cuis: memberCuis(draft), name })
  })
})

describe('keepLanguage', () => {
  it('carries the language and nothing else', () => {
    expect(keepLanguage({ lang: 'en', cuis: '4305857', name: 'Zona' })).toEqual({ lang: 'en' })
    expect(keepLanguage({ lang: 'de', year: 2024 })).toEqual({})
  })
})
