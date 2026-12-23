import Papa from 'papaparse';
import { t } from '@lingui/core/macro';
import type { AdvancedMapDatasetJsonItem, AdvancedMapDatasetReferenceRow } from '@/features/advanced-map-datasets/types';
import { normalizeNumberText, numberCellToDisplay, readNumber } from './read-number';

/**
 * Pasted or imported rows matched to UATs. Two shapes are read:
 * - a headed table (the column names below, as today's exports write them): the value and note columns by name;
 * - plain lines: the first column a SIRUTA code or a name („Victoria, Iași” names the county too), the last the value.
 * A spreadsheet's number cells are numbers already; text cells are read as typed (`readNumber`).
 */

export type ImportProblem =
  | { kind: 'no-value' }
  | { kind: 'conflicting-values'; code: string }
  | { kind: 'not-number'; value: string }
  | { kind: 'unknown-siruta'; code: string }
  | { kind: 'ambiguous'; name: string; count: number }
  | { kind: 'unknown-place'; place: string }
  /** „1.234” in an old file: one thousand two hundred thirty-four, or one point two three four. */
  | { kind: 'ambiguous-number'; value: string; thousands: string; decimal: string }
  /** More filled cells than the header names: an unquoted „12,5” in a comma-separated file. */
  | { kind: 'extra-cells' };

export interface ImportLine {
  /** 1-based, the header and blank lines counted. */
  readonly line: number;
  /** The line's cells, joined by tabs. */
  readonly raw: string;
  readonly sirutaCode: string | null;
  /** The value as the field shows it („1234,5”), or the text as typed when it is not a number; empty for none. */
  readonly display: string;
  readonly problem: ImportProblem | null;
  /** A headed table's note column, when it has one. */
  readonly note?: AdvancedMapDatasetJsonItem | null;
}

type Cell = string | number;

const IMPORT_HEADER_ALIASES = {
  sirutaCode: ['siruta_code', 'siruta', 'siruta code', 'natcode'],
  cui: ['cui', 'uat_code', 'uat code'],
  name: ['name', 'uat', 'uat_name', 'uat name', 'locality'],
  county: ['county', 'county_name', 'county name', 'judet', 'județ'],
  value: ['value', 'valoare', 'amount'],
  text: ['text'],
  link: ['link'],
  markdown: ['markdown'],
} as const;

type HeaderColumn = keyof typeof IMPORT_HEADER_ALIASES;

/**
 * Rows of cells, one per line (blank lines kept, so a problem names the right line). Lines split on a tab or „;”, as
 * the first line is written; on a comma only in a file whose first line is a recognised header (`commaHeader`), where
 * a quoted „"12,5"” keeps its comma. Plain comma lines are not guessed at: „100004,12,5” stays one cell, and is
 * reported as missing its value.
 */
function textToMatrix(text: string, { commaHeader }: { readonly commaHeader: boolean }): string[][] {
  const firstLine = text.split(/\r?\n/).find((line) => line.trim() !== '') ?? '';
  const commaTable = commaHeader && headerColumns(Papa.parse<string[]>(firstLine, { delimiter: ',' }).data[0] ?? []) !== null;
  const delimiter = firstLine.includes('\t') ? '\t' : firstLine.includes(';') ? ';' : commaTable ? ',' : '\t';
  const { data } = Papa.parse<string[]>(text, { delimiter });
  return data.map((cells) => cells.map((cell) => cell.trim()));
}

/** Pasted lines: split on a tab or „;” only. A pasted comma header is no table (its commas may be decimal commas). */
export function pasteToMatrix(text: string): string[][] {
  return textToMatrix(text, { commaHeader: false });
}

/** A CSV or TSV file's text: as a paste, and a comma-separated file with a recognised header is read as a table. */
export function fileTextToMatrix(text: string): string[][] {
  return textToMatrix(text, { commaHeader: true });
}

/** A CSV or TSV file as text; a spreadsheet through SheetJS, loaded only then, with its number cells as numbers. */
export async function readImportFile(file: File): Promise<(string | number)[][]> {
  if (/\.(csv|tsv|txt)$/i.test(file.name)) {
    return fileTextToMatrix(await file.text());
  }

  const XLSX = await import('xlsx');
  const workbook = XLSX.read(await file.arrayBuffer(), { type: 'array' });
  const firstSheetName = workbook.SheetNames[0];
  const sheet = firstSheetName === undefined ? undefined : workbook.Sheets[firstSheetName];
  if (sheet === undefined) {
    return [];
  }

  return XLSX.utils
    .sheet_to_json<unknown[]>(sheet, { header: 1, defval: '', raw: true, blankrows: true })
    .map((cells) => cells.map((cell) => (typeof cell === 'number' ? cell : String(cell ?? '').trim())));
}

function foldText(text: string): string {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

function cellText(cell: Cell | undefined): string {
  return cell === undefined ? '' : String(cell).trim();
}

/**
 * One dot and exactly three digits after it („1.234”): typed, it groups thousands (1234), but files exported before
 * values were read the Romanian way wrote one point two three four that way. An import does not guess.
 */
const AMBIGUOUS_DOT = /^[+-]?[1-9]\d{0,2}\.\d{3}$/;

/** The value a cell holds, as the field shows it, or why it is not one. */
function readValue(cell: Cell | undefined): { readonly display: string; readonly problem: ImportProblem | null } {
  if (typeof cell === 'number') {
    const display = numberCellToDisplay(cell);
    return { display, problem: Number.isFinite(cell) ? null : { kind: 'not-number', value: display } };
  }
  // Signs and spaces read once („−1.234” is as ambiguous as „-1.234”), for the check and the number alike; text that is
  // not a number is shown as it was written.
  const raw = cellText(cell);
  const text = normalizeNumberText(raw);
  if (AMBIGUOUS_DOT.test(text)) {
    return { display: text, problem: { kind: 'ambiguous-number', value: text, thousands: text.replace('.', ''), decimal: text.replace('.', ',') } };
  }
  const number = readNumber({ text });
  return number === null ? { display: raw, problem: { kind: 'not-number', value: raw } } : { display: number.display, problem: null };
}

function readNote(cells: { readonly text: string; readonly link: string; readonly markdown: string }): AdvancedMapDatasetJsonItem | null {
  if (cells.text !== '') return { type: 'text', value: { text: cells.text } };
  if (cells.link !== '') {
    const labelled = /^\[([^\]]+)\]\((https?:\/\/[^)]+)\)$/i.exec(cells.link);
    return labelled
      ? { type: 'link', value: { url: labelled[2]!.trim(), label: labelled[1]!.trim() } }
      : { type: 'link', value: { url: cells.link, label: null } };
  }
  if (cells.markdown !== '') return { type: 'markdown', value: { markdown: cells.markdown } };
  return null;
}

function headerColumns(cells: readonly Cell[]): Record<HeaderColumn, number> | null {
  const headers = cells.map((cell) => (typeof cell === 'string' ? cell.trim().toLowerCase() : ''));
  const columns = Object.fromEntries(
    Object.entries(IMPORT_HEADER_ALIASES).map(([column, aliases]) => [column, headers.findIndex((header) => (aliases as readonly string[]).includes(header))])
  ) as Record<HeaderColumn, number>;
  const hasData = columns.value >= 0 || columns.text >= 0 || columns.link >= 0 || columns.markdown >= 0;
  const hasPlace = columns.sirutaCode >= 0 || columns.cui >= 0 || columns.name >= 0;
  return hasData && hasPlace ? columns : null;
}

export function matchImportRows({
  matrix,
  directory,
}: {
  readonly matrix: readonly (readonly (string | number)[])[];
  readonly directory: readonly AdvancedMapDatasetReferenceRow[];
}): readonly ImportLine[] {
  const bySiruta = new Map(directory.map((uat) => [uat.sirutaCode, uat]));
  const byCui = new Map(directory.map((uat) => [uat.cui, uat]));
  const byName = new Map<string, AdvancedMapDatasetReferenceRow[]>();
  for (const uat of directory) {
    const key = foldText(uat.name);
    byName.set(key, [...(byName.get(key) ?? []), uat]);
  }

  /** The UAT a SIRUTA code, a CUI or a name (with its county, when given) points to, or why none does. */
  const findPlace = (place: { readonly siruta: string; readonly cui?: string; readonly name: string; readonly county: string }): { sirutaCode: string } | ImportProblem => {
    if (place.siruta !== '') {
      return bySiruta.has(place.siruta) ? { sirutaCode: place.siruta } : { kind: 'unknown-siruta', code: place.siruta };
    }
    if (place.cui !== undefined && place.cui !== '') {
      const uat = byCui.get(place.cui);
      return uat ? { sirutaCode: uat.sirutaCode } : { kind: 'unknown-place', place: place.cui };
    }
    const candidates = (byName.get(foldText(place.name)) ?? []).filter((uat) => place.county === '' || foldText(uat.countyName) === foldText(place.county));
    if (candidates.length === 1) return { sirutaCode: candidates[0]!.sirutaCode };
    if (candidates.length > 1) return { kind: 'ambiguous', name: place.name, count: candidates.length };
    return { kind: 'unknown-place', place: place.county === '' ? place.name : `${place.name}, ${place.county}` };
  };

  const firstRow = matrix.findIndex((cells) => cells.some((cell) => cellText(cell) !== ''));
  const header = matrix[firstRow] ?? [];
  const columns = headerColumns(header);
  const at = (cells: readonly Cell[], index: number): string => (index < 0 ? '' : cellText(cells[index]));
  const lines: ImportLine[] = [];

  matrix.forEach((cells, index) => {
    if ((columns !== null && index === firstRow) || cells.every((cell) => cellText(cell) === '')) return;
    const line = index + 1;
    const raw = cells.map((cell) => cellText(cell)).join('\t');

    if (columns !== null) {
      if (cells.slice(header.length).some((cell) => cellText(cell) !== '')) {
        lines.push({ line, raw, sirutaCode: null, display: '', problem: { kind: 'extra-cells' } });
        return;
      }
      const note = readNote({ text: at(cells, columns.text), link: at(cells, columns.link), markdown: at(cells, columns.markdown) });
      const value = at(cells, columns.value) === '' ? { display: '', problem: null } : readValue(cells[columns.value]);
      const place = findPlace({ siruta: at(cells, columns.sirutaCode), cui: at(cells, columns.cui), name: at(cells, columns.name), county: at(cells, columns.county) });
      const problem = value.problem ?? ('kind' in place ? place : null);
      lines.push({ line, raw, sirutaCode: problem === null && 'sirutaCode' in place ? place.sirutaCode : null, display: value.display, problem, note });
      return;
    }

    const valueCell = cells.length < 2 ? undefined : cells[cells.length - 1];
    if (cellText(valueCell) === '') {
      lines.push({ line, raw, sirutaCode: null, display: '', problem: { kind: 'no-value' } });
      return;
    }
    const value = readValue(valueCell);
    const placeText = cellText(cells[0]);
    const [name = '', county = ''] = /^\d+$/.test(placeText) ? [] : placeText.split(',').map((part) => part.trim());
    const place = findPlace({ siruta: /^\d+$/.test(placeText) ? placeText : '', name, county });
    const problem = value.problem ?? ('kind' in place ? place : null);
    lines.push({ line, raw, sirutaCode: problem === null && 'sirutaCode' in place ? place.sirutaCode : null, display: value.display, problem });
  });

  // Compare resolved places, including a name and a code for the same UAT. Keep decimal precision
  // while treating 2 and 2,00 alike. A note-only line can displace a numbered line in the merge,
  // but a wholly empty row never participates.
  const values = new Map<string, string>();
  const conflicts = new Set<string>();
  for (const { sirutaCode, display, note } of lines) {
    if (sirutaCode === null || (display === '' && !note)) continue;
    const value = display.includes(',') ? display.replace(/0+$/, '').replace(/,$/, '') : display;
    if (values.has(sirutaCode) && values.get(sirutaCode) !== value) conflicts.add(sirutaCode);
    values.set(sirutaCode, value);
  }

  return lines.map((line): ImportLine => {
    const code = line.sirutaCode;
    if (code === null || !conflicts.has(code) || (line.display === '' && !line.note)) return line;
    return { ...line, sirutaCode: null, problem: { kind: 'conflicting-values', code } };
  });
}

/** Why a line was not imported, in words. */
export function describeImportProblem(problem: ImportProblem): string {
  switch (problem.kind) {
    case 'conflicting-values': {
      const { code } = problem;
      return t`SIRUTA ${code} has different values on multiple lines. Keep just one value.`;
    }
    case 'no-value':
      return t`the value is missing (put a Tab or “;” before it)`;
    case 'not-number': {
      const { value } = problem;
      return t`“${value}” is not a number`;
    }
    case 'unknown-siruta': {
      const { code } = problem;
      return t`SIRUTA ${code} is not in the list of UATs`;
    }
    case 'ambiguous': {
      const { name, count } = problem;
      return t`${count} UATs are named “${name}”: add the county (“${name}, Iași”) or the SIRUTA code`;
    }
    case 'unknown-place': {
      const { place } = problem;
      return t`I can’t find the UAT “${place}”`;
    }
    case 'ambiguous-number': {
      const { value, thousands, decimal } = problem;
      return t`“${value}” can mean ${thousands} or ${decimal}. Write it without the dot or with a comma.`;
    }
    case 'extra-cells':
      return t`the line has more cells than its header: put a value with a decimal comma in quotes, or separate the columns with “;”`;
  }
}
