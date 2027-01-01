import { describe, expect, it } from 'vitest'
import { codeInCell, columnsOf, listOf, readTable, type Table } from './read-list'

/** A made-up code that passes the check digit. */
const code = (digits: string): string => {
  for (let last = 0; last <= 9; last += 1) if (codeInCell(`${digits}${last}`) !== null) return `${digits}${last}`
  throw new Error(`no code begins with ${digits}`)
}
const [A, B, C] = [code('123456'), code('234567'), code('345678')] as const

const table = (text: string) => readTable(new File([text], 'membri.csv'))

describe('a fiscal code in a cell', () => {
  it.each([
    ['as it is', A, A],
    ['with RO and blanks', ` RO ${A.slice(0, 3)} ${A.slice(3)} `, A],
    ['with the zeros a spreadsheet pads', `000${A}`, A],
    ['with a wrong check digit', `${A.slice(0, -1)}${(Number(A.slice(-1)) + 1) % 10}`, null],
    ['too long to be one', '1'.repeat(13), null],
    ['among other words', `CIF ${A}`, null],
    ['nothing', '', null],
  ])('%s', (_case, cell, expected) => {
    expect(codeInCell(cell)).toBe(expected)
  })
})

describe('the check digit', () => {
  it.each(['4305857', '4485391', '4267117', '14399840'])('passes %s, the code of a public body or a listed company', (known) => {
    expect(codeInCell(known)).toBe(known)
  })
})

describe('a file read in the browser', () => {
  it.each([
    ['commas', `Nume,CIF,Relație\nUnu,${A},Membru\n`],
    ['semicolons, as a Romanian Excel writes', `Nume;CIF;Relație\nUnu;${A};Membru\n`],
    ['tabs', `Nume\tCIF\tRelație\nUnu\t${A}\tMembru\n`],
  ])('finds its columns with %s', async (_case, text) => {
    const read = await table(text)
    expect(read.names).toEqual(['Nume', 'CIF', 'Relație'])
    expect(columnsOf(read)).toEqual({ code: 1, label: 2 })
    expect(listOf(read, { code: 1, label: 2 }).groups).toEqual([{ label: 'Membru', codes: [A] }])
  })

  it.each([
    ['left open', `Nume,CIF\nUnu,${A}\n"Doi,${B}\nTrei,${C}\n`],
    ['not doubled inside a name', `Nume,CIF\nUnu,${A}\n"Asociația "Doi" nouă",${B}\nTrei,${C}\n`],
  ])('refuses a file with a quotation mark %s: rows would be missing without a word', async (_case, text) => {
    await expect(table(text)).rejects.toThrow('quotation mark')
  })

  it('reads the older Romanian encoding too', async () => {
    // „Relaţie;CIF" and „fundaţie" in windows-1250, where ţ is the byte 0xFE.
    const bytes = [...'Rela'].map((letter) => letter.charCodeAt(0)).concat(0xfe, ...[...`ie;CIF\nfunda`].map((letter) => letter.charCodeAt(0)), 0xfe, ...[...`ie;${A}\n`].map((letter) => letter.charCodeAt(0)))
    const read = await readTable(new File([new Uint8Array(bytes)], 'membri.csv'))
    expect(read.names).toEqual(['Relaţie', 'CIF'])
    expect(listOf(read, { code: 1, label: 0 }).groups).toEqual([{ label: 'fundaţie', codes: [A] }])
  })

  it('never takes a column for the codes by what is in it, only by its name', async () => {
    expect(columnsOf(await table(`Nume,Telefon,Cod\nUnu,${A},${B}\n`))).toEqual({ code: null, label: null })
    expect(columnsOf(await table(`Denumire,Cod fiscal\nUnu,${A}\n`))).toEqual({ code: 1, label: null })
    expect(columnsOf(await table(`Telefon\n${A}\n`))).toEqual({ code: null, label: null })
    const bare = await table(`${A}\n${B}\n`)
    expect(columnsOf(bare)).toEqual({ code: null, label: null })
    // Without a line of names, its first line is a row like the others.
    expect(bare.names).toEqual([null])
    expect(listOf(bare, { code: 0, label: null }).groups).toEqual([{ label: null, codes: [A, B] }])
  })

  it('leaves out a row whose cells have moved, since another column stands in the codes’ place', async () => {
    // An unquoted comma in the name: the telephone moves under „CIF".
    const read = await table(`Nume,Telefon,CIF,Relație\nPopescu, Ion,${A},${B},Membru\nUnu,0700,${C}\n`)
    const list = listOf(read, { code: 2, label: 3 })
    expect(list.leftOut).toEqual([2])
    expect(list.groups).toEqual([{ label: null, codes: [C] }])
  })

  it('says which rows stay on the computer, by their number in the file', async () => {
    const read = await table(`CIF,Relație\n${A},Membru\n,Membru\n\n${'1'.repeat(13)},Membru\n${B},\n${A},membru\n`)
    const list = listOf(read, { code: 0, label: 1 })
    expect(list.leftOut).toEqual([3, 5])
    // One spelling of a label, one mention of a code; a row without a label has the list's own.
    expect(list.groups).toEqual([{ label: 'Membru', codes: [A] }, { label: null, codes: [B] }])
    expect(list.rowOf.get(B)).toBe(6)
    expect(list.problem).toBeNull()
  })

  it.each([
    ['six labels', () => ['a', 'b', 'c', 'd', 'e', 'f'].map((label, index) => `${code(`10000${index}`)},${label}`), { kind: 'many-labels', count: 6 }],
    ['a label that is a sentence', () => [`${A},${'x'.repeat(41)}`], { kind: 'long-label', rows: [2] }],
    ['one code with two labels', () => [`${A},Membru`, `${B},Membru`, `${A},Partener`], { kind: 'two-labels', rows: [4] }],
    ['no code at all', () => ['abc,Membru'], { kind: 'no-codes' }],
  ])('refuses %s', async (_case, rows, problem) => {
    const read = await table(['CIF,Relație', ...rows()].join('\n'))
    expect(listOf(read, { code: 0, label: 1 }).problem).toEqual(problem)
  })

  it('refuses more codes than the API takes', () => {
    const many: Table = { names: ['CIF'], rows: Array.from({ length: 20_001 }, (_, index) => ({ row: index + 2, cells: [code(String(100_000 + index))] })) }
    expect(listOf(many, { code: 0, label: null }).problem).toEqual({ kind: 'many-codes', count: 20_001 })
    expect(listOf({ ...many, rows: many.rows.slice(1) }, { code: 0, label: null }).problem).toBeNull()
  })

  it('takes nothing before a column is chosen', async () => {
    expect(listOf(await table(`Nume,Telefon\nUnu,${A}\n`), { code: null, label: null })).toMatchObject({ groups: [], leftOut: [], problem: null })
  })
})
