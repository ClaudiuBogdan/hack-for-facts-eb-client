import { describe, expect, it } from 'vitest'

import { MAX_GROUP_MEMBERS } from '@/features/entity-groups/lib/group-address'
import { parseAppSearch, stringifyAppSearch } from '@/lib/router-search-codec'
import {
  addCodes,
  addPick,
  clearMembers,
  createDraft,
  draftSearch,
  memberCuis,
  parsePastedCuis,
  readDraftAddress,
  removeMember,
  renameDraft,
  sameGroup,
  withoutCodes,
} from './group-editor.state'

const CLUJ = { cui: '4305857', name: 'MUNICIPIUL CLUJ-NAPOCA', county: 'CLUJ' }
const FLORESTI = { cui: '4485391', name: 'COMUNA FLORESTI', county: 'CLUJ' }
const codes = (count: number, from = 1000001) => Array.from({ length: count }, (_, index) => String(from + index))
const cuisOf = (draft: { readonly members: readonly { readonly cui: string }[] }) => draft.members.map((member) => member.cui)

describe('parsePastedCuis', () => {
  it.each([
    ['commas', '4305857, 4485391'],
    ['spaces', '4305857 4485391'],
    ['new lines', '4305857\r\n4485391\n'],
    ['semicolons', '4305857;4485391'],
    ['dashes', '4305857-4485391'],
    ['long dashes', '4305857 – 4485391'],
    ['tabs and quotes', '"4305857"\t"4485391"'],
    ['the RO prefix, joined or apart', 'RO4305857, RO 4485391'],
  ])('reads a list separated by %s', (_, text) => {
    expect(parsePastedCuis(text)).toEqual({ cuis: ['4305857', '4485391'], refused: [] })
  })

  it('keeps each code once, sorted as the page does', () => {
    expect(parsePastedCuis('4485391 4305857 04485391')?.cuis).toEqual(['4305857', '4485391'])
  })

  it('names the numbers that are no code', () => {
    expect(parsePastedCuis('4305857, 4485391, 12345678901')).toEqual({ cuis: ['4305857', '4485391'], refused: ['12345678901'] })
  })

  it('takes the codes out of a pasted table and ignores its words', () => {
    expect(parsePastedCuis('Cluj-Napoca\t4305857\nSector 1 Floresti\t4485391')).toEqual({ cuis: ['4305857', '4485391'], refused: [] })
  })

  it.each([
    ['one code', '4305857'],
    ['a name', 'Primăria Cluj-Napoca'],
    ['a name with small numbers', 'Școala 12 Sector 3'],
    ['a period', 'buget 2024-2025'],
    ['nothing', '  '],
  ])('is no list: %s', (_, text) => {
    expect(parsePastedCuis(text)).toBeNull()
  })
})

describe('the draft', () => {
  it('puts the newest pick first and keeps what the search returned', () => {
    const draft = addPick(addPick(createDraft(), CLUJ), FLORESTI)
    expect(draft.members).toEqual([FLORESTI, CLUJ])
    // A picked institution has its name: nothing to read.
    expect(draft.asked).toEqual([])
  })

  it('changes nothing for an institution already in the group', () => {
    const draft = addPick(createDraft(), CLUJ)
    expect(addPick(draft, CLUJ)).toBe(draft)
    const pasted = addCodes(draft, { cuis: ['4305857', '4485391'], refused: [] })
    expect(cuisOf(pasted)).toEqual(['4485391', '4305857'])
    expect(pasted.members[1]).toEqual(CLUJ)
  })

  it('asks for the names of pasted codes in a batch of their own, each code once', () => {
    const first = addCodes(createDraft(), { cuis: ['4305857', '4485391'], refused: [] })
    const second = addCodes(removeMember(first, '4485391'), { cuis: ['4485391', '4505359'], refused: ['12345678901'] })
    expect(second.asked).toEqual([['4305857', '4485391'], ['4505359']])
    expect(second.refused).toEqual(['12345678901'])
    // The next change drops the notice.
    expect(removeMember(second, '4505359').refused).toEqual([])
  })

  it('never asks for an empty batch', () => {
    const draft = addPick(createDraft(), CLUJ)
    expect(addCodes(draft, { cuis: ['4305857'], refused: [] }).asked).toEqual([])
    expect(createDraft({ cuis: [] }).asked).toEqual([])
  })

  it('stops at the cap and counts what stayed out', () => {
    const full = addCodes(addPick(createDraft(), CLUJ), { cuis: codes(MAX_GROUP_MEMBERS + 4), refused: [] })
    expect(full.members).toHaveLength(MAX_GROUP_MEMBERS)
    expect(full.overflow).toBe(5)
    expect(full.asked[0]).toHaveLength(MAX_GROUP_MEMBERS - 1)
    expect(addPick(full, FLORESTI)).toBe(full)
    expect(removeMember(full, CLUJ.cui).overflow).toBe(0)
  })

  it('caps the members it starts from', () => {
    const draft = createDraft({ cuis: codes(MAX_GROUP_MEMBERS + 1) })
    expect(draft.members).toHaveLength(MAX_GROUP_MEMBERS)
    expect(draft.overflow).toBe(1)
  })

  it('removes one, empties the list, and keeps the name', () => {
    const draft = renameDraft(addPick(addPick(createDraft(), CLUJ), FLORESTI), 'Zona ')
    // As typed: a cleaned value would eat the space before the next word.
    expect(draft.name).toBe('Zona ')
    expect(cuisOf(removeMember(draft, CLUJ.cui))).toEqual([FLORESTI.cui])
    expect(clearMembers(draft)).toMatchObject({ members: [], name: 'Zona ' })
  })

  it('starts from members with names and reads only what they lack', () => {
    const draft = createDraft({ members: [CLUJ, { ...FLORESTI, county: null }], name: 'Zona' })
    expect(draft.members[1]).toEqual({ ...FLORESTI, county: null })
    expect(draft.asked).toEqual([[FLORESTI.cui]])
  })

  it('is the same group whatever the order and the spaces in the name', () => {
    const draft = renameDraft(addPick(addPick(createDraft(), CLUJ), FLORESTI), 'Zona')
    expect(sameGroup(draft, renameDraft(addPick(addPick(createDraft(), FLORESTI), CLUJ), 'Zona '))).toBe(true)
    expect(sameGroup(draft, removeMember(draft, CLUJ.cui))).toBe(false)
    expect(sameGroup(draft, renameDraft(draft, 'Alta'))).toBe(false)
  })

  it('leaves codes that are no public institution out', () => {
    const draft = addCodes(createDraft(), { cuis: ['4305857', '999999991'], refused: [] })
    expect(memberCuis(withoutCodes(draft, ['999999991']))).toEqual(['4305857'])
    expect(withoutCodes(draft, [])).toBe(draft)
  })
})

describe('the address', () => {
  const roundTrip = (search: Record<string, unknown>) => readDraftAddress(parseAppSearch(stringifyAppSearch(search)))

  it('writes the codes sorted and dashed, the name cleaned, and keeps the other keys', () => {
    const draft = renameDraft(addPick(addPick(createDraft(), FLORESTI), CLUJ), '  Zona   Cluj ')
    expect(draftSearch({ v: 'creare', lang: 'en' }, draft)).toEqual({ v: 'creare', lang: 'en', cuis: '4305857-4485391', name: 'Zona Cluj' })
  })

  it('drops the keys of an empty draft', () => {
    expect(stringifyAppSearch(draftSearch({ v: 'creare', cuis: '4305857', name: 'x' }, createDraft()))).toBe('?v=creare')
  })

  it('comes back from the router as it was: two codes, one code, a name in digits', () => {
    const one = renameDraft(addPick(createDraft(), CLUJ), '2024')
    expect(roundTrip(draftSearch({}, one))).toEqual({ cuis: ['4305857'], name: '2024' })
    expect(roundTrip(draftSearch({}, addPick(one, FLORESTI)))).toEqual({ cuis: ['4305857', '4485391'], name: '2024' })
    // Typed by hand, without quotes: the router reads numbers.
    expect(readDraftAddress(parseAppSearch('?cuis=4305857&name=2024'))).toEqual({ cuis: ['4305857'], name: '2024' })
  })

  it('reads nothing from an address without a draft', () => {
    expect(readDraftAddress({ cuis: true, name: null })).toEqual({ cuis: [], name: '' })
  })
})
