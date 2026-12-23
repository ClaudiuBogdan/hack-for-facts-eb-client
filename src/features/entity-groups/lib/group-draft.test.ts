import { describe, expect, it } from 'vitest'

import { MAX_GROUP_MEMBERS } from './group-address'
import { addCodes, addPick, clearMembers, createDraft, memberCuis, parsePastedCuis, putBackMembers, removeMember, renameDraft, sameGroup, withoutCodes } from './group-draft'

const CLUJ = { cui: '4305857', name: 'MUNICIPIUL CLUJ-NAPOCA', place: { isUat: true, locality: 'MUNICIPIUL CLUJ-NAPOCA', county: 'CLUJ' } }
const FLORESTI = { cui: '4485391', name: 'COMUNA FLORESTI', place: { isUat: true, locality: 'FLOREȘTI', county: 'CLUJ' } }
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
    ['brackets, after names', 'Municipiul Cluj-Napoca (4305857), Comuna Florești [4485391]'],
    ['labels and colons', 'CUI:4305857, CIF:4485391'],
    ['bars', '4305857|4485391'],
    ['Romanian and English quotes', '„4305857” “4485391”'],
    ['commas, with a full stop at the end', '4305857, 4485391.'],
  ])('reads a list separated by %s', (_, text) => {
    expect(parsePastedCuis(text)).toEqual({ cuis: ['4305857', '4485391'], refused: [] })
  })

  it.each([
    ['1.', (row: number) => `${String(row)}. `],
    ['1)', (row: number) => ` ${String(row)}) `],
    ['(1)', (row: number) => `(${String(row)})\t`],
  ])('leaves out the row numbers of a list numbered %s', (_, marker) => {
    expect(parsePastedCuis(`${marker(1)}4305857\n${marker(2)}4485391`)).toEqual({ cuis: ['4305857', '4485391'], refused: [] })
    const rows = codes(60).map((cui, index) => `${marker(index + 1)}${cui}`)
    const draft = addCodes(createDraft(), parsePastedCuis(rows.join('\r\n')) ?? { cuis: [], refused: [] })
    expect(cuisOf(draft)).toEqual(codes(60))
    expect(draft.overflow).toBe(0)
  })

  it.each([
    ['as it is', ''],
    ['with a name and a year', '?name=Zona%20(12345),%2054321&year=2024'],
    ['with a slash and a fragment', '/#harta-12345'],
  ])('takes the codes of a pasted group page address %s', (_, end) => {
    expect(parsePastedCuis(`https://transparenta.eu/entities/group/4267117-4305857-4485391${end}`)).toEqual({ cuis: ['4267117', '4305857', '4485391'], refused: [] })
  })

  it('takes the codes of institution addresses, one per line', () => {
    expect(parsePastedCuis('https://transparenta.eu/entities/4305857?year=2024\nhttp://127.0.0.1:3007/entities/4485391')).toEqual({ cuis: ['4305857', '4485391'], refused: [] })
  })

  it.each([
    ['semicolons', 'A;https://a.ro;4305857\nB;https://b.ro/;4485391\nC;https://c.ro/;4505359', ['4305857', '4485391', '4505359']],
    ['commas', 'https://a.ro,4305857\nhttps://b.ro,4485391', ['4305857', '4485391']],
    ['a semicolon after the year', 'https://transparenta.eu/entities/group/4267117-4305857?year=2024;4485391', ['4267117', '4305857', '4485391']],
  ])('keeps the codes beside an address in a row: %s', (_, text, cuis) => {
    expect(parsePastedCuis(text)).toEqual({ cuis, refused: [] })
  })

  it('answers for a long run of full stops', () => {
    expect(parsePastedCuis(`${'.'.repeat(50_000)}a`)).toBeNull()
  })

  it('keeps each code once, in the order of the list', () => {
    expect(parsePastedCuis('4485391 4305857 04485391')?.cuis).toEqual(['4485391', '4305857'])
  })

  it('names the numbers that are no code', () => {
    expect(parsePastedCuis('4305857, 4485391, 12345678901')).toEqual({ cuis: ['4305857', '4485391'], refused: ['12345678901'] })
  })

  it('takes the codes out of a pasted table and ignores its words', () => {
    expect(parsePastedCuis('Cluj-Napoca\t4305857\nSector 1 Floresti\t4485391')).toEqual({ cuis: ['4305857', '4485391'], refused: [] })
  })

  it.each([
    ['a list of codes', '1234, 4305857'],
    ['a column with its header CUI', 'CUI\n1234\n4305857'],
    ['a column with its header cif', 'cif:\r\n1234\r\n4305857'],
  ])('keeps a short code in %s', (_, text) => {
    expect(parsePastedCuis(text)).toEqual({ cuis: ['1234', '4305857'], refused: [] })
  })

  it('takes no short number beside any other word', () => {
    expect(parsePastedCuis('CUI Sector 1234 4305857 4485391')).toEqual({ cuis: ['4305857', '4485391'], refused: [] })
  })

  it('keeps a date whole', () => {
    expect(parsePastedCuis('4305857, 4485391, 22.12.2026.')).toEqual({ cuis: ['4305857', '4485391'], refused: ['22.12.2026'] })
    expect(parsePastedCuis('4305857, 4485391, 22/12/2026')).toEqual({ cuis: ['4305857', '4485391'], refused: ['22/12/2026'] })
  })

  it.each([
    ['one code', '4305857'],
    ['the address of one institution', 'https://transparenta.eu/entities/4305857?year=2024&name=12345'],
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

  it('adds pasted codes without a name, and says what the last paste left out until the next addition', () => {
    const first = addCodes(createDraft(), { cuis: ['4305857', '4485391'], refused: [] })
    expect(first.members).toEqual([
      { cui: '4305857', name: null, place: null },
      { cui: '4485391', name: null, place: null },
    ])
    const second = addCodes(first, { cuis: ['4505359'], refused: ['12345678901'] })
    expect(second.refused).toEqual(['12345678901'])
    expect(removeMember(second, '4505359').refused).toEqual(['12345678901'])
    expect(addPick(second, { cui: '999', name: null, place: null }).refused).toEqual([])
    expect(addCodes(second, { cuis: ['999', '4505359'], refused: [] }).refused).toEqual([])
    expect(clearMembers(second).refused).toEqual([])
  })

  it('stops at the cap and counts what stayed out', () => {
    const full = addCodes(addPick(createDraft(), CLUJ), { cuis: codes(MAX_GROUP_MEMBERS + 4), refused: [] })
    expect(full.members).toHaveLength(MAX_GROUP_MEMBERS)
    expect(full.overflow).toBe(5)
    expect(addPick(full, FLORESTI)).toBe(full)
    const lessOne = removeMember(full, CLUJ.cui)
    expect(lessOne.overflow).toBe(5)
    expect(addPick(lessOne, FLORESTI).overflow).toBe(0)
    expect(clearMembers(full).overflow).toBe(0)
  })

  it('keeps the first 100 of 150 pasted codes', () => {
    const pasted = parsePastedCuis(codes(150).join('\n'))
    const draft = addCodes(createDraft(), pasted ?? { cuis: [], refused: [] })
    expect(cuisOf(draft)).toEqual(codes(100))
    expect(draft.overflow).toBe(50)
  })

  it('keeps the first lines of a long list, whatever the size of their codes, beside those already in the group', () => {
    const lines = codes(120).reverse()
    const present = [3, 20, 50, 77, 90].map((index) => lines[index] as string)
    const pasted = parsePastedCuis(lines.join('\n'))
    expect(pasted?.cuis).toEqual(lines)

    const draft = addCodes(createDraft({ cuis: present }), pasted ?? { cuis: [], refused: [] })

    expect(new Set(cuisOf(draft))).toEqual(new Set(lines.slice(0, 100)))
    expect(cuisOf(draft).slice(0, 95)).toEqual(lines.slice(0, 100).filter((cui) => !present.includes(cui)))
    expect(draft.overflow).toBe(20)
    // Only the address sorts.
    expect(memberCuis(draft)).toEqual(lines.slice(0, 100).reverse())
  })

  it('caps the codes it starts from', () => {
    const draft = createDraft({ cuis: codes(150) })
    expect(cuisOf(draft)).toEqual(codes(100))
    expect(draft.overflow).toBe(50)
  })

  it('caps the members it starts from, and counts them with the codes that did not fit', () => {
    const members = codes(101).map((cui) => ({ cui, name: `Instituția ${cui}`, place: null }))
    const draft = createDraft({ members })
    expect(cuisOf(draft)).toEqual(codes(100))
    expect(draft.overflow).toBe(1)
    // The 101st member again and one new code: two that did not fit.
    expect(createDraft({ members, cuis: ['1000101', '4305857'] })).toEqual({ ...draft, overflow: 2 })
  })

  it('keeps a repeated code once, and never counts below zero', () => {
    expect(createDraft({ members: [CLUJ, FLORESTI, CLUJ], cuis: ['4485391', '4505359', '4505359'] })).toMatchObject({
      members: [{ cui: '4505359' }, CLUJ, FLORESTI],
      overflow: 0,
    })
    const added = addCodes(createDraft(), { cuis: ['4305857', '4305857'], refused: [] })
    expect(cuisOf(added)).toEqual(['4305857'])
    expect(added.overflow).toBe(0)
  })

  it('adds nothing to a list already over the cap', () => {
    const over = { ...createDraft(), members: codes(102).map((cui) => ({ cui, name: null, place: null })) }
    const next = addCodes(over, { cuis: codes(5, 2_000_001), refused: [] })
    expect(next.members).toEqual(over.members)
    expect(next.overflow).toBe(5)
  })

  it('removes one, empties the list, and keeps the name', () => {
    const draft = renameDraft(addPick(addPick(createDraft(), CLUJ), FLORESTI), 'Zona ')
    // As typed: a cleaned value would eat the space before the next word.
    expect(draft.name).toBe('Zona ')
    expect(cuisOf(removeMember(draft, CLUJ.cui))).toEqual([FLORESTI.cui])
    expect(clearMembers(draft)).toMatchObject({ members: [], name: 'Zona ' })
  })

  it('takes an emptied list back in its order, under the name it has by then', () => {
    const draft = createDraft({ members: [FLORESTI, CLUJ], name: 'Zona' })
    const later = addCodes(renameDraft(clearMembers(draft), 'Zona nouă'), { cuis: [], refused: ['98765432109'] })
    expect(putBackMembers(later, draft.members)).toEqual({ members: [FLORESTI, CLUJ], name: 'Zona nouă', refused: [], overflow: 0 })
  })

  it('starts from members with their names, and a name', () => {
    const members = [CLUJ, { ...FLORESTI, place: null }]
    expect(createDraft({ members, name: 'Zona' })).toEqual({ members, name: 'Zona', refused: [], overflow: 0 })
  })

  it('is the same group whatever the order and the spaces in the name', () => {
    const draft = renameDraft(addPick(addPick(createDraft(), CLUJ), FLORESTI), 'Zona')
    expect(sameGroup(draft, renameDraft(addPick(addPick(createDraft(), FLORESTI), CLUJ), 'Zona '))).toBe(true)
    expect(sameGroup(draft, removeMember(draft, CLUJ.cui))).toBe(false)
    expect(sameGroup(draft, renameDraft(draft, 'Alta'))).toBe(false)
    // What stayed out is no part of the group.
    expect(sameGroup(draft, { ...draft, refused: ['999999991'], overflow: 3 })).toBe(true)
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
