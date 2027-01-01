import Papa from 'papaparse'

/**
 * A user's own list, read from a CSV in the browser. The file stays on the
 * computer: only values that pass as fiscal codes are ever sent, and never a
 * column the user did not name or pick, since a member list holds telephones
 * and people beside its codes.
 */

/** What the API takes: codes in one list, labels, and a label's length. */
export const LIST_LIMITS = { codes: 20_000, labels: 5, label: 40 } as const

const CHECK_KEY = [7, 5, 3, 2, 1, 7, 5, 3, 2] as const

/** The last digit of a fiscal code follows from the others; a telephone's or a personal code's does not. */
function passesCheck(code: string): boolean {
  const digits = [...code].map(Number)
  const last = digits.pop()
  const key = CHECK_KEY.slice(CHECK_KEY.length - digits.length)
  const sum = digits.reduce((total, digit, at) => total + digit * (key[at] ?? 0), 0)
  return ((sum * 10) % 11) % 10 === last
}

/** The fiscal code a cell holds, without `RO`, blanks and the zeros a spreadsheet pads; null for anything else. */
export function codeInCell(cell: string): string | null {
  const code = /^(?:RO)?0*([1-9]\d{1,9})$/iu.exec(cell.replace(/\s+/gu, ''))?.[1]
  return code !== undefined && passesCheck(code) ? code : null
}

export interface Table {
  /** The columns, by name; null where the file begins with a row instead of names. */
  readonly names: readonly (string | null)[]
  /**
   * The rows with something in them, each with its number in the file, as a spreadsheet counts. A row with more cells
   * than columns has none: a comma inside a name moved them, and a telephone may stand where the code should.
   */
  readonly rows: readonly { readonly row: number; readonly cells: readonly string[] }[]
}

/** UTF-8, or the encoding an older Romanian Excel saves a CSV in. */
function decode(bytes: ArrayBuffer): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return new TextDecoder('windows-1250').decode(bytes)
  }
}

export async function readTable(file: File): Promise<Table> {
  const { data, errors } = Papa.parse<string[]>(decode(await file.arrayBuffer()).trimEnd(), { delimitersToGuess: [',', ';', '\t', '|'] })
  // A quotation mark left open takes the rest of the file into one cell: the rows before it are not the user's list.
  if (errors.some(({ type }) => type === 'Quotes')) throw new Error('The file has a quotation mark that is not closed.')
  const rows = data.map((cells, index) => ({ row: index + 1, cells: cells.map((cell) => cell.trim()) })).filter(({ cells }) => cells.some((cell) => cell !== ''))
  const [first] = rows
  const named = first !== undefined && !first.cells.some((cell) => codeInCell(cell) !== null)
  const width = first?.cells.length ?? 0
  return {
    names: Array.from({ length: width }, (_, at) => (named ? first.cells[at] || null : null)),
    rows: (named ? rows.slice(1) : rows).map(({ row, cells }) => ({ row, cells: cells.length > width ? [] : cells })),
  }
}

export interface Columns {
  readonly code: number | null
  readonly label: number | null
}

const fold = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
const CODE_NAME = /\b(?:cui|cif|cod(?:ul)? (?:unic|fiscal|de identificare|de inregistrare))\b/u
const LABEL_NAME = /\b(?:etichet\w*|relati\w*|label|tag|relation)\b/u

/** The columns the file's own names point to. A column's content is never a reason: a telephone looks like a code. */
export function columnsOf({ names }: Table): Columns {
  const at = (pattern: RegExp) => {
    const found = names.findIndex((name) => name !== null && pattern.test(fold(name)))
    return found === -1 ? null : found
  }
  return { code: at(CODE_NAME), label: at(LABEL_NAME) }
}

export type ListProblem =
  | { readonly kind: 'no-codes' }
  | { readonly kind: 'many-codes' | 'many-labels'; readonly count: number }
  | { readonly kind: 'long-label' | 'two-labels'; readonly rows: readonly number[] }

export interface ReadList {
  /** The codes by label, in the file's order; the null label is that of rows without one. */
  readonly groups: readonly { readonly label: string | null; readonly codes: readonly string[] }[]
  /** The rows without a fiscal code: they are not sent. */
  readonly leftOut: readonly number[]
  /** The row that first names each code. */
  readonly rowOf: ReadonlyMap<string, number>
  /** Why the list cannot be used as it is. */
  readonly problem: ListProblem | null
}

export function listOf({ rows }: Table, { code: codeColumn, label: labelColumn }: Columns): ReadList {
  const groups = new Map<string, { readonly label: string | null; readonly codes: string[] }>()
  const labelOf = new Map<string, string>()
  const rowOf = new Map<string, number>()
  const [leftOut, long, twice]: [number[], number[], number[]] = [[], [], []]
  if (codeColumn === null) return { groups: [], leftOut, rowOf, problem: null }
  for (const { row, cells } of rows) {
    const code = codeInCell(cells[codeColumn] ?? '')
    if (code === null) {
      leftOut.push(row)
      continue
    }
    const label = labelColumn === null ? '' : (cells[labelColumn] ?? '').replace(/\s+/gu, ' ')
    if (label.length > LIST_LIMITS.label) long.push(row)
    const key = fold(label)
    const known = labelOf.get(code)
    if (known !== undefined) {
      if (known !== key) twice.push(row)
      continue
    }
    labelOf.set(code, key)
    rowOf.set(code, row)
    const group = groups.get(key) ?? { label: label === '' ? null : label, codes: [] }
    group.codes.push(code)
    groups.set(key, group)
  }
  const problem: ListProblem | null =
    rowOf.size === 0
      ? { kind: 'no-codes' }
      : rowOf.size > LIST_LIMITS.codes
        ? { kind: 'many-codes', count: rowOf.size }
        : groups.size > LIST_LIMITS.labels
          ? { kind: 'many-labels', count: groups.size }
          : long.length > 0
            ? { kind: 'long-label', rows: long }
            : twice.length > 0
              ? { kind: 'two-labels', rows: twice }
              : null
  return { groups: [...groups.values()], leftOut, rowOf, problem }
}
