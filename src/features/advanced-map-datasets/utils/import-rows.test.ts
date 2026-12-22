import { describe, expect, it, vi } from 'vitest'
import type { AdvancedMapDatasetReferenceRow } from '@/features/advanced-map-datasets/types'
import { describeImportProblem, fileTextToMatrix, matchImportRows, pasteToMatrix, readImportFile } from './import-rows'

const sheetJs = vi.hoisted(() => ({ loads: 0 }))

vi.mock('xlsx', () => {
  sheetJs.loads += 1
  return {
    read: () => ({ SheetNames: ['Foaie1'], Sheets: { Foaie1: {} } }),
    utils: { sheet_to_json: () => [['siruta', 'valoare'], [100004, 1.234], ['100013', '12,5']] },
  }
})

const uat = (sirutaCode: string, name: string, countyName: string): AdvancedMapDatasetReferenceRow => ({
  uatId: `uat-${sirutaCode}`,
  sirutaCode,
  cui: `c${sirutaCode}`,
  name,
  countyName,
})

const directory: readonly AdvancedMapDatasetReferenceRow[] = [
  uat('100004', 'Alba Iulia', 'Alba'),
  uat('100013', 'Victoria', 'Iași'),
  uat('100022', 'Victoria', 'Brașov'),
  uat('100031', 'Sânpetru', 'Brașov'),
]

const match = (text: string) => matchImportRows({ matrix: pasteToMatrix(text), directory })
/** A CSV or TSV file's text: only there is a comma-separated header read. */
const matchFile = (text: string) => matchImportRows({ matrix: fileTextToMatrix(text), directory })

describe('matchImportRows', () => {
  it('matches SIRUTA, names, name+county; reports ambiguous and unknown with reasons', () => {
    const lines = match(['100022\t12,5', 'Alba Iulia\t1.234,5', 'Victoria, Iași\t8', 'sanpetru\t4,5', 'Victoria\t3', '999999\t1', 'Atlantida\t3', '100004\tn/a', '100004'].join('\n'))

    expect(lines.map(({ line, sirutaCode, display, problem }) => ({ line, sirutaCode, display, problem }))).toEqual([
      { line: 1, sirutaCode: '100022', display: '12,5', problem: null },
      { line: 2, sirutaCode: '100004', display: '1234,5', problem: null },
      { line: 3, sirutaCode: '100013', display: '8', problem: null },
      { line: 4, sirutaCode: '100031', display: '4,5', problem: null },
      { line: 5, sirutaCode: null, display: '3', problem: { kind: 'ambiguous', name: 'Victoria', count: 2 } },
      { line: 6, sirutaCode: null, display: '1', problem: { kind: 'unknown-siruta', code: '999999' } },
      { line: 7, sirutaCode: null, display: '3', problem: { kind: 'unknown-place', place: 'Atlantida' } },
      { line: 8, sirutaCode: null, display: 'n/a', problem: { kind: 'not-number', value: 'n/a' } },
      { line: 9, sirutaCode: null, display: '', problem: { kind: 'no-value' } },
    ])
  })

  it('flags every conflicting line and keeps equal decimals and distinct places', () => {
    const lines = matchFile(['siruta;value', '100004;2', '100004;9', '100004;2', '100013;2,00', '100013;2', '100022;8'].join('\n'))
    expect(lines.slice(0, 3).map((line) => line.problem)).toEqual(Array(3).fill({ kind: 'conflicting-values', code: '100004' }))
    expect(lines.slice(3).map((line) => line.problem)).toEqual([null, null, null])
  })

  it('flags a note-only line that would displace a number for the same place', () => {
    const lines = match('siruta;value;text\n100004;2;\n100004;;Notă\n100013;;Alta')
    expect(lines.map((line) => line.problem?.kind)).toEqual(['conflicting-values', 'conflicting-values', undefined])
    expect(lines[2]?.note).toEqual({ type: 'text', value: { text: 'Alta' } })
  })

  it('does not round away a conflict or count a wholly empty value row', () => {
    // Fifteen decimals: a plain number would round the two values to the same one.
    const close = `2,${'0'.repeat(14)}1`
    const lines = match(`siruta;value\n100004;${close}\n100004;${close}1\n100013;\n100013;1`)
    expect(lines.map((line) => line.problem?.kind)).toEqual(['conflicting-values', 'conflicting-values', undefined, undefined])
  })

  it('splits a pasted line on a tab, else on „;”, keeping a decimal comma in the value', () => {
    expect(pasteToMatrix('Sânpetru, Brașov;4,5')).toEqual([['Sânpetru, Brașov', '4,5']])
    expect(pasteToMatrix('Victoria, Iași\t8\n\n100004\t1')).toEqual([['Victoria, Iași', '8'], [''], ['100004', '1']])
    expect(fileTextToMatrix('siruta_code,value\n100004,"1,234"')).toEqual([['siruta_code', 'value'], ['100004', '1,234']])
  })

  it('Astra A12: a pasted comma header is not a table: its lines stay one cell each, never 12 and a note 5', () => {
    expect(pasteToMatrix('siruta,value,text\n100004,12,5')).toEqual([['siruta,value,text'], ['100004,12,5']])
    const lines = match(['siruta,value,text', '100004,12,5'].join('\n'))
    expect(lines.every((line) => line.sirutaCode === null && line.problem !== null)).toBe(true)
    // The same text from a file is a headed table.
    expect(matchFile(['siruta,value,text', '100004,"12,5",nota'].join('\n'))).toEqual([
      { line: 2, raw: '100004\t12,5\tnota', sirutaCode: '100004', display: '12,5', problem: null, note: { type: 'text', value: { text: 'nota' } } },
    ])
  })

  it('keeps today’s headed files with note columns', () => {
    const lines = matchFile(['siruta_code,value,text,link,name', '100004,"12,5",Notă,,Alba Iulia', '100013,,,[Raport](https://example.com/r),Victoria', '100022,,,,Victoria'].join('\n'))

    expect(lines).toEqual([
      { line: 2, raw: '100004\t12,5\tNotă\t\tAlba Iulia', sirutaCode: '100004', display: '12,5', problem: null, note: { type: 'text', value: { text: 'Notă' } } },
      {
        line: 3,
        raw: '100013\t\t\t[Raport](https://example.com/r)\tVictoria',
        sirutaCode: '100013',
        display: '',
        problem: null,
        note: { type: 'link', value: { url: 'https://example.com/r', label: 'Raport' } },
      },
      { line: 4, raw: '100022\t\t\t\tVictoria', sirutaCode: '100022', display: '', problem: null, note: null },
    ])
  })

  it('finds a headed row by name and county when it has no SIRUTA column', () => {
    const lines = match(['name;county;valoare', 'Victoria;Brașov;2', 'Victoria;;3'].join('\n'))

    expect(lines.map(({ sirutaCode, problem }) => ({ sirutaCode, problem }))).toEqual([
      { sirutaCode: '100022', problem: null },
      { sirutaCode: null, problem: { kind: 'ambiguous', name: 'Victoria', count: 2 } },
    ])
  })

  it('reads a spreadsheet’s number cells as numbers and its text cells as typed', () => {
    const lines = matchImportRows({ matrix: [[100004, 1.234], [100013, 0.1 + 0.2], ['100022', '1.234,5']], directory })

    expect(lines.map(({ sirutaCode, display, problem }) => ({ sirutaCode, display, problem }))).toEqual([
      { sirutaCode: '100004', display: '1,234', problem: null },
      { sirutaCode: '100013', display: '0,3', problem: null },
      { sirutaCode: '100022', display: '1234,5', problem: null },
    ])
  })
})

describe('matchImportRows: what it does not guess', () => {
  it('does not split a pasted line on a comma', () => {
    expect(pasteToMatrix('100004,12,5')).toEqual([['100004,12,5']])
    expect(match('100004,12,5')).toEqual([{ line: 1, raw: '100004,12,5', sirutaCode: null, display: '', problem: { kind: 'no-value' } }])
  })

  it('refuses a line of a comma file with more cells than its header (an unquoted „12,5”)', () => {
    const lines = matchFile(['siruta_code,value', '100004,12,5', '100013,"12,5"'].join('\n'))

    expect(lines.map(({ line, sirutaCode, display, problem }) => ({ line, sirutaCode, display, problem }))).toEqual([
      { line: 2, sirutaCode: null, display: '', problem: { kind: 'extra-cells' } },
      { line: 3, sirutaCode: '100013', display: '12,5', problem: null },
    ])
    expect(describeImportProblem({ kind: 'extra-cells' })).toBe('the line has more cells than its header: put a value with a decimal comma in quotes, or separate the columns with “;”')
  })

  it('reads a comma file whose header cells are quoted (as R writes it)', () => {
    const lines = matchFile(['"siruta_code","value"', '"100004","12,5"'].join('\n'))

    expect(lines.map(({ line, sirutaCode, display, problem }) => ({ line, sirutaCode, display, problem }))).toEqual([
      { line: 2, sirutaCode: '100004', display: '12,5', problem: null },
    ])
  })

  it('refuses „1.234” from a paste or a file as ambiguous, with both readings', () => {
    const pasted = match(['100004\t1.234', '100013\t1.234,5', '100022\t1234', '100031\t-1.234'].join('\n'))
    const filed = matchFile(['siruta_code,value', '100004,1.234'].join('\n'))

    expect(pasted.map(({ sirutaCode, display, problem }) => ({ sirutaCode, display, problem }))).toEqual([
      { sirutaCode: null, display: '1.234', problem: { kind: 'ambiguous-number', value: '1.234', thousands: '1234', decimal: '1,234' } },
      { sirutaCode: '100013', display: '1234,5', problem: null },
      { sirutaCode: '100022', display: '1234', problem: null },
      { sirutaCode: null, display: '-1.234', problem: { kind: 'ambiguous-number', value: '-1.234', thousands: '-1234', decimal: '-1,234' } },
    ])
    expect(filed[0]?.problem).toEqual({ kind: 'ambiguous-number', value: '1.234', thousands: '1234', decimal: '1,234' })
    expect(describeImportProblem({ kind: 'ambiguous-number', value: '1.234', thousands: '1234', decimal: '1,234' })).toBe(
      '“1.234” can mean 1234 or 1,234. Write it without the dot or with a comma.'
    )
  })

  it('Astra A11: a typographic minus or dash, and spaces, are read once, before the ambiguity check', () => {
    const lines = match(['100004;\u22121.234', '100013;\u20131.234', '100022;\u2212 1\u00a0234,5', '100031;\u20142,5', '100004;nu se aplică', '100013;5 \u2013 7'].join('\n'))

    expect(lines.map(({ sirutaCode, display, problem }) => ({ sirutaCode, display, problem }))).toEqual([
      { sirutaCode: null, display: '-1.234', problem: { kind: 'ambiguous-number', value: '-1.234', thousands: '-1234', decimal: '-1,234' } },
      { sirutaCode: null, display: '-1.234', problem: { kind: 'ambiguous-number', value: '-1.234', thousands: '-1234', decimal: '-1,234' } },
      { sirutaCode: '100022', display: '-1234,5', problem: null },
      { sirutaCode: '100031', display: '-2,5', problem: null },
      // Not a number: said as it was written.
      { sirutaCode: null, display: 'nu se aplică', problem: { kind: 'not-number', value: 'nu se aplică' } },
      { sirutaCode: null, display: '5 \u2013 7', problem: { kind: 'not-number', value: '5 \u2013 7' } },
    ])
  })

  it('names the source line of a problem after blank lines', () => {
    const lines = match(['100004\t1', '', '', 'Atlantida\t3'].join('\n'))

    expect(lines.map(({ line, problem }) => ({ line, problem }))).toEqual([
      { line: 1, problem: null },
      { line: 4, problem: { kind: 'unknown-place', place: 'Atlantida' } },
    ])
  })
})

describe('readImportFile', () => {
  it('loads SheetJS only for a spreadsheet', async () => {
    const csv = new File(['siruta_code,value\n100004,"1,5"\n'], 'valori.csv', { type: 'text/csv' })
    expect(await readImportFile(csv)).toEqual([['siruta_code', 'value'], ['100004', '1,5'], ['']])
    expect(sheetJs.loads).toBe(0)

    const xlsx = new File([new Uint8Array([1, 2, 3])], 'valori.xlsx')
    expect(await readImportFile(xlsx)).toEqual([['siruta', 'valoare'], [100004, 1.234], ['100013', '12,5']])
    expect(sheetJs.loads).toBe(1)
  })
})
