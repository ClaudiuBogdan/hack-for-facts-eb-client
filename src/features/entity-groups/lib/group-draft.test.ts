import { describe, expect, it } from 'vitest'

import { MAX_GROUP_MEMBERS } from './group-address'
import { addCodes, addPick, clearMembers, createDraft, memberCuis, parsePastedCuis, removeMember, renameDraft, sameGroup, withoutCodes } from './group-draft'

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

  it('keeps a short code in a list of codes', () => {
    expect(parsePastedCuis('1234, 4305857')).toEqual({ cuis: ['1234', '4305857'], refused: [] })
  })

  it.each([
    ['one code', '4305857'],
    ['a name', 'Primăria Cluj-Napoca'],
    ['a name with small numbers', 'Școala 12 Sector 3'],
    ['a period with a word', 'buget 2024-2025'],
    ['a period', '2024-2025'],
    ['nothing', '  '],
  ])('is no list: %s', (_, text) => {
    expect(parsePastedCuis(text)).toBeNull()
  })
})

describe('the draft', () => {
  it('puts the newest pick first and keeps what the search returned', () => {
    const draft = addPick(addPick(createDraft(), CLUJ), FLORESTI)
    expect(draft.members).toEqual([FLORESTI, CLUJ])
  })

  it('changes nothing for an institution already in the group', () => {
    const draft = addPick(createDraft(), CLUJ)
    expect(addPick(draft, CLUJ)).toBe(draft)
    const pasted = addCodes(draft, { cuis: ['4305857', '4485391'], refused: [] })
    expect(cuisOf(pasted)).toEqual(['4485391', '4305857'])
    expect(pasted.members[1]).toEqual(CLUJ)
  })

  it('adds pasted codes without a name, and says what the last paste left out until the next change', () => {
    const first = addCodes(createDraft(), { cuis: ['4305857', '4485391'], refused: [] })
    expect(first.members).toEqual([
      { cui: '4305857', name: null, county: null },
      { cui: '4485391', name: null, county: null },
    ])
    const second = addCodes(first, { cuis: ['4505359'], refused: ['12345678901'] })
    expect(second.refused).toEqual(['12345678901'])
    expect(removeMember(second, '4505359').refused).toEqual([])
  })

  it('stops at the cap and counts what stayed out', () => {
    const full = addCodes(addPick(createDraft(), CLUJ), { cuis: codes(MAX_GROUP_MEMBERS + 4), refused: [] })
    expect(full.members).toHaveLength(MAX_GROUP_MEMBERS)
    expect(full.overflow).toBe(5)
    expect(addPick(full, FLORESTI)).toBe(full)
    expect(removeMember(full, CLUJ.cui).overflow).toBe(0)
  })

  it('keeps the first 100 of 150 pasted codes', () => {
    const pasted = parsePastedCuis(codes(150).join('\n'))
    const draft = addCodes(createDraft(), pasted ?? { cuis: [], refused: [] })
    expect(cuisOf(draft)).toEqual(codes(100))
    expect(draft.overflow).toBe(50)
  })

  it('caps the codes it starts from', () => {
    const draft = createDraft({ cuis: codes(150) })
    expect(cuisOf(draft)).toEqual(codes(100))
    expect(draft.overflow).toBe(50)
  })

  it('removes one, empties the list, and keeps the name', () => {
    const draft = renameDraft(addPick(addPick(createDraft(), CLUJ), FLORESTI), 'Zona ')
    // As typed: a cleaned value would eat the space before the next word.
    expect(draft.name).toBe('Zona ')
    expect(cuisOf(removeMember(draft, CLUJ.cui))).toEqual([FLORESTI.cui])
    expect(clearMembers(draft)).toMatchObject({ members: [], name: 'Zona ' })
  })

  it('starts from members with their names, and a name', () => {
    const members = [CLUJ, { ...FLORESTI, county: null }]
    expect(createDraft({ members, name: 'Zona' })).toEqual({ members, name: 'Zona', refused: [], overflow: 0 })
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

  it('lists the codes ascending, as the address does', () => {
    expect(memberCuis(addPick(addPick(createDraft(), CLUJ), { ...FLORESTI, cui: '999' }))).toEqual(['999', '4305857'])
  })
})
