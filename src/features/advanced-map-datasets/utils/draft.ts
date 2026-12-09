import { plural, t } from '@lingui/core/macro';
import { generateHash } from '@/lib/utils';
import { MapDecimal } from '@/lib/map-series/decimal';
import {
  compareAdvancedMapDatasetRowsByName,
  createAdvancedMapDatasetPayloadDraft,
  type AdvancedMapDatasetJsonItem,
  type AdvancedMapDatasetJsonItemType,
  hasAdvancedMapDatasetPayloadDraftData,
  resolveAdvancedMapDatasetPayloadDraft,
  type AdvancedMapDatasetDraft,
  type AdvancedMapDatasetDraftRow,
  type AdvancedMapDatasetImportIssue,
  type AdvancedMapDatasetImportResult,
  type AdvancedMapDatasetReferenceRow,
  type AdvancedMapDatasetSavePayload,
  type AdvancedMapDatasetVisibility,
} from '@/features/advanced-map-datasets/types';
import { formatAdvancedMapDatasetJsonValue } from '@/features/advanced-map-datasets/utils/json-value-format';
import { describeImportProblem, matchImportRows, pasteToMatrix, readImportFile } from '@/features/advanced-map-datasets/utils/import-rows';
import { displayToApi, readNumber, tidyValue } from '@/features/advanced-map-datasets/utils/read-number';

export { formatAdvancedMapDatasetJsonValue };

const PAYLOAD_TYPE_ORDER: readonly AdvancedMapDatasetJsonItemType[] = ['text', 'link', 'markdown'];

/**
 * A row's value as hashes and change counts compare it: the number it holds, however written („12,50”, „12.5”), or
 * the text as typed when it is not a number.
 */
function getComparableNumberText(text: string): string {
  const api = displayToApi(text);
  return api === null ? text.trim() : new MapDecimal(api).toString();
}

export function getAdvancedMapDatasetRowNumberText(
  row: Pick<AdvancedMapDatasetDraftRow, 'valueNumber' | 'rawValue' | 'valueText' | 'value'>
): string {
  if (typeof row.valueNumber === 'string' && row.valueNumber.trim().length > 0) {
    return row.valueNumber;
  }

  if (typeof row.valueText === 'string' && row.valueText.trim().length > 0) {
    return row.valueText;
  }

  if (typeof row.rawValue === 'string' && row.rawValue.trim().length > 0) {
    return row.rawValue;
  }

  if (typeof row.valueNumber === 'string') {
    return row.valueNumber;
  }

  if (typeof row.value === 'string') {
    return row.value;
  }

  if (typeof row.value === 'number' && Number.isFinite(row.value)) {
    return String(row.value);
  }

  return '';
}

/** The payload the editor shows for a row: its payload draft when it has one, else its stored value. */
export function getAdvancedMapDatasetRowValueJson(
  row: Pick<AdvancedMapDatasetDraftRow, 'payloadDraft' | 'valueJson'>
): AdvancedMapDatasetJsonItem | null {
  return resolveAdvancedMapDatasetPayloadDraft(row.payloadDraft, row.valueJson).valueJson;
}

function getComparableAdvancedMapDatasetRowContent(row: AdvancedMapDatasetDraftRow | undefined): string {
  if (row === undefined) {
    return JSON.stringify(['', null]);
  }

  const payloadState = resolveAdvancedMapDatasetPayloadDraft(row.payloadDraft, row.valueJson);
  const payload = payloadState.valueJson ?? (payloadState.hasDraftData ? payloadState.payloadDraft : null);

  return JSON.stringify([getComparableNumberText(getAdvancedMapDatasetRowNumberText(row)), payload]);
}

export function countAdvancedMapDatasetChangedRows(
  previousRows: readonly AdvancedMapDatasetDraftRow[],
  nextRows: readonly AdvancedMapDatasetDraftRow[]
): number {
  const previousRowsBySirutaCode = new Map(previousRows.map((row) => [row.sirutaCode, row]));

  return nextRows.filter((row) => {
    const previousRow = previousRowsBySirutaCode.get(row.sirutaCode);
    return (
      previousRow !== row &&
      getComparableAdvancedMapDatasetRowContent(previousRow) !== getComparableAdvancedMapDatasetRowContent(row)
    );
  }).length;
}

export function getAdvancedMapDatasetPayloadTypes(
  rows: readonly Pick<AdvancedMapDatasetDraftRow, 'valueJson'>[]
): AdvancedMapDatasetJsonItemType[] {
  const presentTypes = new Set<AdvancedMapDatasetJsonItemType>();

  for (const row of rows) {
    if (row.valueJson) {
      presentTypes.add(row.valueJson.type);
    }
  }

  return PAYLOAD_TYPE_ORDER.filter((type) => presentTypes.has(type));
}

function createDraftRow(
  referenceRow: AdvancedMapDatasetReferenceRow,
  rawValue: string,
  valueJson: AdvancedMapDatasetJsonItem | null,
  source: AdvancedMapDatasetDraftRow['source'],
  validationMessage: string | null
): AdvancedMapDatasetDraftRow {
  const parsedNumericValue = readNumber({ text: rawValue })?.value ?? null;

  return {
    ...referenceRow,
    valueNumber: rawValue,
    valueJson,
    payloadDraft: valueJson ? createAdvancedMapDatasetPayloadDraft(valueJson) : null,
    value: rawValue,
    rawValue,
    valueText: rawValue,
    source,
    importedFrom: source,
    isEmpty: rawValue.trim() === '',
    parsedNumericValue,
    payloadValidationMessage: null,
    validationMessage,
    validationError: validationMessage,
  };
}

/**
 * Imported rows (`matchImportRows`) as today's editor merges them: one draft row per UAT, the imported ones filled,
 * and an issue for each line that could not be matched or read. Only the UATs present in the import change.
 */
function importMatrix(
  matrix: readonly (readonly (string | number)[])[],
  referenceRows: readonly AdvancedMapDatasetReferenceRow[]
): AdvancedMapDatasetImportResult {
  const bySirutaCode = new Map(referenceRows.map((row) => [row.sirutaCode, row]));
  const importedRows = new Map<string, AdvancedMapDatasetDraftRow>();
  const issues: AdvancedMapDatasetImportIssue[] = [];
  const addIssue = (rowNumber: number, message: string) => issues.push({ rowIndex: rowNumber, rowNumber, message });

  for (const line of matchImportRows({ matrix, directory: referenceRows })) {
    if (line.problem !== null) {
      addIssue(line.line, describeImportProblem(line.problem));
      continue;
    }

    // A line without a problem names a UAT of this directory.
    const referenceRow = bySirutaCode.get(line.sirutaCode ?? '');
    if (referenceRow === undefined) continue;

    if (importedRows.has(referenceRow.sirutaCode)) {
      const { name } = referenceRow;
      addIssue(line.line, t`The UAT ${name} appears more than once`);
      continue;
    }

    importedRows.set(referenceRow.sirutaCode, createDraftRow(referenceRow, line.display, line.note ?? null, 'import', null));
  }

  const rows = referenceRows
    .map((row) => importedRows.get(row.sirutaCode) ?? createDraftRow(row, '', null, 'manual', null))
    .sort(compareAdvancedMapDatasetRowsByName);

  return {
    rows,
    draftRows: rows,
    importedCount: rows.filter((row) => row.valueNumber.trim() !== '' || row.valueJson !== null).length,
    rejectedCount: issues.length,
    skippedCount: 0,
    issues,
  };
}

export function parseAdvancedMapDatasetTextImport(
  rawText: string,
  referenceRows: AdvancedMapDatasetReferenceRow[]
): AdvancedMapDatasetImportResult {
  // See docs/specs/specs-202604092015-custom-map-data-series-editor.md:
  // spreadsheet import can fill `value` plus exactly one typed payload column per row.
  return importMatrix(pasteToMatrix(rawText), referenceRows);
}

export async function parseAdvancedMapDatasetFileImport(
  file: File,
  referenceRows: AdvancedMapDatasetReferenceRow[]
): Promise<AdvancedMapDatasetImportResult> {
  const matrix = await readImportFile(file);
  const result = importMatrix(matrix, referenceRows);

  const isEmpty = matrix.every((cells) => cells.every((cell) => String(cell).trim() === ''));
  return isEmpty
    ? { ...result, rejectedCount: 1, issues: [{ rowIndex: 1, rowNumber: 1, message: t`The file has no rows to import.` }] }
    : result;
}

export function hydrateAdvancedMapDatasetDraftWithReferenceRows(
  draft: AdvancedMapDatasetDraft,
  referenceRows: readonly AdvancedMapDatasetReferenceRow[]
): AdvancedMapDatasetDraft {
  const referenceRowsBySirutaCode = new Map(referenceRows.map((row) => [row.sirutaCode, row]));
  const existingRowsBySirutaCode = new Map(draft.rows.map((row) => [row.sirutaCode, row]));
  let didChange = false;

  const nextRows = referenceRows.map((referenceRow) => {
    const row = existingRowsBySirutaCode.get(referenceRow.sirutaCode);
    if (!row) {
      didChange = true;
      return createDraftRow(referenceRow, '', null, 'manual', null);
    }

    const matchedReferenceRow = referenceRowsBySirutaCode.get(row.sirutaCode);
    if (!matchedReferenceRow) {
      return row;
    }

    const nextRow: AdvancedMapDatasetDraftRow = {
      ...row,
      uatId: matchedReferenceRow.uatId,
      cui: matchedReferenceRow.cui,
      name: matchedReferenceRow.name,
      levelName: matchedReferenceRow.levelName ?? null,
      countyName: matchedReferenceRow.countyName,
      countyCode: matchedReferenceRow.countyCode ?? null,
      isCounty: matchedReferenceRow.isCounty ?? false,
      reference: {
        uatId: matchedReferenceRow.uatId,
        id: matchedReferenceRow.uatId,
        cui: matchedReferenceRow.cui,
        sirutaCode: matchedReferenceRow.sirutaCode,
        name: matchedReferenceRow.name,
        levelName: matchedReferenceRow.levelName ?? null,
        countyName: matchedReferenceRow.countyName,
        countyCode: matchedReferenceRow.countyCode ?? null,
        isCounty: matchedReferenceRow.isCounty ?? false,
      },
    };

    const hasChanged =
      nextRow.uatId !== row.uatId ||
      nextRow.cui !== row.cui ||
      nextRow.name !== row.name ||
      nextRow.levelName !== row.levelName ||
      nextRow.countyName !== row.countyName ||
      nextRow.countyCode !== row.countyCode ||
      nextRow.isCounty !== row.isCounty ||
      nextRow.reference?.levelName !== row.reference?.levelName;

    if (hasChanged) {
      didChange = true;
      return nextRow;
    }

    return row;
  });

  for (const row of draft.rows) {
    if (referenceRowsBySirutaCode.has(row.sirutaCode)) {
      continue;
    }

    nextRows.push(row);
  }

  if (!didChange) {
    return draft;
  }

  // Only when something changed: this runs on every draft change.
  nextRows.sort(compareAdvancedMapDatasetRowsByName);
  return {
    ...draft,
    rows: nextRows,
    rowsBySirutaCode: Object.fromEntries(nextRows.map((row) => [row.sirutaCode, row])),
  };
}

export function stripEmptyDraftRows(rows: readonly AdvancedMapDatasetDraftRow[]): AdvancedMapDatasetDraftRow[] {
  return rows.filter((row) => {
    const valueNumber = getAdvancedMapDatasetRowNumberText(row).trim();
    return valueNumber !== '' || row.valueJson !== null || hasAdvancedMapDatasetPayloadDraftData(row.payloadDraft);
  });
}

export function serializeAdvancedMapDatasetRowsToCsv(
  rows: readonly AdvancedMapDatasetDraftRow[]
): string {
  // See docs/specs/specs-202604092015-custom-map-data-series-editor.md:
  // export keeps `value` first and uses payload type names as extra columns.
  const payloadTypes = getAdvancedMapDatasetPayloadTypes(
    rows.map((row) => ({ valueJson: getAdvancedMapDatasetRowValueJson(row) }))
  );
  const header = ['siruta_code', 'value', ...payloadTypes, 'name', 'county', 'cui', 'level'].join(',');
  const lines = [header];

  stripEmptyDraftRows(rows)
    .slice()
    .sort((left, right) => left.sirutaCode.localeCompare(right.sirutaCode))
    .forEach((row) => {
      // The value as the field shows it („1234,5”), so a Romanian spreadsheet reads it as a number.
      const value = tidyValue(getAdvancedMapDatasetRowNumberText(row));
      const valueJson = getAdvancedMapDatasetRowValueJson(row);
      const fields = [
        row.sirutaCode,
        value,
        ...payloadTypes.map((payloadType) =>
          valueJson?.type === payloadType ? formatAdvancedMapDatasetJsonValue(valueJson) : ''
        ),
        row.name,
        row.countyName,
        row.cui,
        row.levelName ?? '',
      ];
      lines.push(fields.map((f) => escapeCsvField(f)).join(','));
    });

  return `${lines.join('\n')}\n`;
}

function escapeCsvField(value: string): string {
  const str = String(value ?? '');
  if (str.includes('"') || str.includes(',') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export interface AdvancedMapDatasetJsonExportRow {
  siruta_code: string;
  /** As the API stores it: a dot-decimal string. */
  value_number: string | null;
  value_json: AdvancedMapDatasetJsonItem | null;
  name: string;
  county: string;
  cui: string;
  level: string | null;
}

export interface AdvancedMapDatasetJsonExport {
  schema_version: 1;
  metadata: {
    title: string;
    description: string | null;
    unit: string | null;
    visibility: AdvancedMapDatasetVisibility;
    exported_at: string;
  };
  rows: AdvancedMapDatasetJsonExportRow[];
}

export function serializeAdvancedMapDatasetToJson(
  draft: AdvancedMapDatasetDraft
): string {
  const exportData: AdvancedMapDatasetJsonExport = {
    schema_version: 1,
    metadata: {
      title: draft.title.trim(),
      description: draft.description.trim() === '' ? null : draft.description.trim(),
      unit: draft.unit.trim() === '' ? null : draft.unit.trim(),
      visibility: draft.visibility,
      exported_at: new Date().toISOString(),
    },
    rows: stripEmptyDraftRows(draft.rows)
      .slice()
      .sort((left, right) => left.sirutaCode.localeCompare(right.sirutaCode))
      .map((row) => {
        return {
          siruta_code: row.sirutaCode,
          value_number: displayToApi(getAdvancedMapDatasetRowNumberText(row)),
          value_json: getAdvancedMapDatasetRowValueJson(row),
          name: row.name,
          county: row.countyName,
          cui: row.cui,
          level: row.levelName ?? null,
        };
      }),
  };

  return JSON.stringify(exportData, null, 2);
}

export function createComparableAdvancedMapDatasetDraftHash(draft: AdvancedMapDatasetDraft): string {
  const comparablePayload = {
    title: draft.title.trim(),
    description: draft.description.trim(),
    markdown: draft.markdown.trim(),
    unit: draft.unit.trim(),
    visibility: draft.visibility,
    rows: stripEmptyDraftRows(draft.rows)
      .map((row) => ({
        sirutaCode: row.sirutaCode,
        valueNumber: getComparableNumberText(getAdvancedMapDatasetRowNumberText(row)),
        valueJson: row.valueJson,
        payloadDraft: hasAdvancedMapDatasetPayloadDraftData(row.payloadDraft) ? row.payloadDraft : null,
      }))
      .sort((left, right) => left.sirutaCode.localeCompare(right.sirutaCode)),
  };

  return generateHash(JSON.stringify(comparablePayload));
}

export function createComparableAdvancedMapDatasetRowsHash(
  rows: readonly Pick<
    AdvancedMapDatasetDraftRow,
    'sirutaCode' | 'valueNumber' | 'valueJson' | 'payloadDraft' | 'rawValue' | 'valueText' | 'value'
  >[]
): string {
  const comparableRows = rows
    .filter((row) => {
      const valueNumber = getAdvancedMapDatasetRowNumberText(row).trim();
      return valueNumber !== '' || row.valueJson !== null || hasAdvancedMapDatasetPayloadDraftData(row.payloadDraft);
    })
    .map((row) => ({
      sirutaCode: row.sirutaCode,
      valueNumber: getComparableNumberText(getAdvancedMapDatasetRowNumberText(row)),
      valueJson: row.valueJson,
      payloadDraft: hasAdvancedMapDatasetPayloadDraftData(row.payloadDraft) ? row.payloadDraft : null,
    }))
    .sort((left, right) => left.sirutaCode.localeCompare(right.sirutaCode));

  return generateHash(JSON.stringify(comparableRows));
}

export type AdvancedMapDatasetSaveValidation =
  | { ok: true; payload: AdvancedMapDatasetSavePayload }
  /** `issues` are in the reader's language; `invalidSirutaCodes` names every row whose text is not a number. */
  | { ok: false; issues: string[]; invalidSirutaCodes: string[] };

export function validateAdvancedMapDatasetDraftForSave(draft: AdvancedMapDatasetDraft): AdvancedMapDatasetSaveValidation {
  // Save/export rules are intentionally split:
  // - datasets persist { valueNumber, valueJson }, the number as the API's decimal string („12,5” is sent as „12.5”)
  // - grouped-series / map CSV consume only valueNumber
  // - CSV/clipboard export uses payload type names as columns when present
  // See: docs/specs/specs-202604092015-custom-map-data-series-editor.md
  const issues: string[] = [];
  const invalidSirutaCodes: string[] = [];

  const title = draft.title.trim();
  const unit = draft.unit.trim();
  const nonEmptyRows = stripEmptyDraftRows(draft.rows);

  if (title === '') {
    issues.push(t`Write a title: it is how you find the series in lists and maps.`);
  }

  if (nonEmptyRows.length === 0) {
    issues.push(t`Add at least one value or note.`);
  }

  const seenSirutaCodes = new Set<string>();
  for (const row of nonEmptyRows) {
    const { name } = row;
    if (seenSirutaCodes.has(row.sirutaCode)) {
      issues.push(t`The UAT ${name} appears more than once`);
      continue;
    }

    seenSirutaCodes.add(row.sirutaCode);

    const valueText = getAdvancedMapDatasetRowNumberText(row).trim();
    if (valueText !== '' && readNumber({ text: valueText }) === null) {
      invalidSirutaCodes.push(row.sirutaCode);
    }

    const payloadState = resolveAdvancedMapDatasetPayloadDraft(row.payloadDraft, row.valueJson);
    if (payloadState.hasDraftData && payloadState.validationMessage !== null) {
      issues.push(t`The note for ${name} is not valid.`);
    }

    if (row.valueJson?.type === 'link' && !/^https?:\/\//i.test(row.valueJson.value.url.trim())) {
      issues.push(t`The link for ${name} must start with http:// or https://.`);
    }
  }

  if (invalidSirutaCodes.length > 0) {
    const count = invalidSirutaCodes.length;
    issues.push(plural(count, { one: '# value is not a number', other: '# values are not numbers' }));
  }

  if (issues.length > 0) {
    return { ok: false, issues, invalidSirutaCodes };
  }

  return {
    ok: true,
    payload: {
      title,
      description: draft.description.trim() === '' ? null : draft.description.trim(),
      markdown: draft.markdown.trim() === '' ? null : draft.markdown.trim(),
      unit: unit === '' ? null : unit,
      visibility: draft.visibility,
      csvText: serializeAdvancedMapDatasetRowsToCsv(nonEmptyRows),
      rowsCsv: serializeAdvancedMapDatasetRowsToCsv(nonEmptyRows),
      rows: nonEmptyRows
        .map((row) => ({
          sirutaCode: row.sirutaCode.trim(),
          valueNumber: displayToApi(getAdvancedMapDatasetRowNumberText(row)),
          valueJson: getAdvancedMapDatasetRowValueJson(row),
        }))
        .filter((row) => row.sirutaCode.length > 0 && (row.valueNumber !== null || row.valueJson !== null)),
      rowCount: nonEmptyRows.length,
      hasJsonRows: nonEmptyRows.some((row) => getAdvancedMapDatasetRowValueJson(row) !== null),
    },
  };
}

/** The name an export downloads under: the title without diacritics or punctuation, or „serie-de-date”. */
export function getAdvancedMapDatasetExportFileName(title: string, extension: 'csv' | 'json'): string {
  const slug = title
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return `${slug || 'serie-de-date'}.${extension}`;
}
