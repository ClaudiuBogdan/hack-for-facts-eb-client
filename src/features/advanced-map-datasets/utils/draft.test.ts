import { describe, expect, it, vi } from 'vitest';
import { AdvancedMapDatasetJsonItemSchema, type AdvancedMapDatasetDetail, type AdvancedMapDatasetRow } from '@/features/advanced-map-datasets/api/schemas';
import {
  AdvancedMapDatasetDraftRowSchema,
  AdvancedMapDatasetDraftSchema,
  createEmptyAdvancedMapDatasetDraft,
  mapDatasetDetailToDraft,
  toSerializableAdvancedMapDatasetDraft,
  type AdvancedMapDatasetDraft,
  type AdvancedMapDatasetDraftRow,
  type AdvancedMapDatasetReferenceRow,
  type AdvancedMapDatasetSavePayload,
} from '@/features/advanced-map-datasets/types';
import { mergeAdvancedMapDatasetClipboardRowsIntoDraft } from './clipboard';
import {
  countAdvancedMapDatasetChangedRows,
  createComparableAdvancedMapDatasetDraftHash,
  createComparableAdvancedMapDatasetRowsHash,
  getAdvancedMapDatasetExportFileName,
  hydrateAdvancedMapDatasetDraftWithReferenceRows,
  parseAdvancedMapDatasetTextImport,
  serializeAdvancedMapDatasetRowsToCsv,
  serializeAdvancedMapDatasetToJson,
  validateAdvancedMapDatasetDraftForSave,
  type AdvancedMapDatasetJsonExport,
} from './draft';
import { matchImportRows, pasteToMatrix } from './import-rows';
import { apiNumberToDisplay } from './read-number';

const referenceRows: AdvancedMapDatasetReferenceRow[] = [
  {
    uatId: 'uat-1',
    cui: '4270740',
    sirutaCode: '143450',
    name: 'Sibiu',
    levelName: 'Municipiu resedinta de judet',
    countyName: 'Sibiu',
    countyCode: 'SB',
    isCounty: false,
  },
  {
    uatId: 'uat-2',
    cui: '4406266',
    sirutaCode: '144928',
    name: 'Miercurea Sibiului',
    levelName: 'Oras',
    countyName: 'Sibiu',
    countyCode: 'SB',
    isCounty: false,
  },
];

function filled(reference: AdvancedMapDatasetReferenceRow, valueNumber: string) {
  return { ...reference, valueNumber, valueJson: null, value: valueNumber, rawValue: valueNumber, valueText: valueNumber, source: 'manual', importedFrom: 'manual' };
}

function okPayload(
  result: ReturnType<typeof validateAdvancedMapDatasetDraftForSave>
): AdvancedMapDatasetSavePayload & { rows: NonNullable<AdvancedMapDatasetSavePayload['rows']> } {
  if (!result.ok) throw new Error(result.issues.join(' '));
  return { ...result.payload, rows: result.payload.rows ?? [] };
}

// SIRUTA order (100004 < 100013 < 100022 < 100031) differs from name order.
const directoryRows: AdvancedMapDatasetReferenceRow[] = [
  { uatId: 'u1', cui: 'c1', sirutaCode: '100004', name: 'Victoria', countyName: 'Iași' },
  { uatId: 'u2', cui: 'c2', sirutaCode: '100013', name: 'Bârla', countyName: 'Argeș' },
  { uatId: 'u3', cui: 'c3', sirutaCode: '100022', name: 'Victoria', countyName: 'Brașov' },
  { uatId: 'u4', cui: 'c4', sirutaCode: '100031', name: 'Ălmaș', countyName: 'Arad' },
];
const directory = new Map(directoryRows.map((each) => [each.sirutaCode, each]));

function detail(rows: readonly (Partial<AdvancedMapDatasetRow> & { readonly sirutaCode: string })[]): AdvancedMapDatasetDetail {
  return {
    id: 'dataset-1',
    userId: 'user-1',
    publicId: null,
    title: 'Series',
    description: null,
    markdown: null,
    markdownText: null,
    unit: null,
    visibility: 'private',
    rowCount: rows.length,
    referenceCount: 0,
    replacedAt: null,
    createdAt: '2026-12-01T09:00:00.000Z',
    updatedAt: '2026-12-01T10:00:00.000Z',
    rows: rows.map((each) => ({ valueNumber: null, valueJson: null, ...each })),
  };
}

function row(draft: AdvancedMapDatasetDraft, sirutaCode: string): AdvancedMapDatasetDraftRow {
  const found = draft.rows.find((each) => each.sirutaCode === sirutaCode);
  if (!found) throw new Error(`No row ${sirutaCode}`);
  return found;
}

/** A directory of `count` UATs, as the editor normalises it before any value is typed. */
function normalizeEmptyRows(count: number): AdvancedMapDatasetDraft {
  const rows = Array.from({ length: count }, (_, index): AdvancedMapDatasetReferenceRow => ({
    uatId: `u${index}`,
    cui: `c${index}`,
    sirutaCode: String(100000 + index),
    name: `UAT ${index}`,
    countyName: 'Alba',
  }));
  return toSerializableAdvancedMapDatasetDraft(createEmptyAdvancedMapDatasetDraft('k', rows));
}

describe('advanced-map-datasets draft hydration', () => {
  it('hydrates missing UAT metadata from the reference directory', () => {
    const draft = createEmptyAdvancedMapDatasetDraft('resource-1', referenceRows);
    const staleRow = {
      ...draft.rows[0],
      levelName: null,
      reference: undefined,
    };
    const staleDraft: AdvancedMapDatasetDraft = {
      ...draft,
      rows: [staleRow],
      rowsBySirutaCode: {
        [staleRow.sirutaCode]: staleRow,
      },
    };

    const hydratedDraft = hydrateAdvancedMapDatasetDraftWithReferenceRows(staleDraft, referenceRows);

    expect(hydratedDraft).not.toBe(staleDraft);
    expect(hydratedDraft.rows.map((row) => row.name)).toEqual(['Miercurea Sibiului', 'Sibiu']);
    expect(hydratedDraft.rows.find((row) => row.sirutaCode === '143450')).toMatchObject({
      name: 'Sibiu',
      levelName: 'Municipiu resedinta de judet',
      countyName: 'Sibiu',
      countyCode: 'SB',
    });
    expect(hydratedDraft.rowsBySirutaCode['143450']).toMatchObject({
      levelName: 'Municipiu resedinta de judet',
      countyName: 'Sibiu',
    });
  });

  it('adds missing rows back into stale drafts when the reference directory is larger', () => {
    const staleDraft = createEmptyAdvancedMapDatasetDraft('resource-1', [referenceRows[1]]);

    const hydratedDraft = hydrateAdvancedMapDatasetDraftWithReferenceRows(staleDraft, referenceRows);

    expect(hydratedDraft.rows).toHaveLength(2);
    expect(hydratedDraft.rowsBySirutaCode['143450']).toMatchObject({
      name: 'Sibiu',
      levelName: 'Municipiu resedinta de judet',
    });
  });
});

describe('advanced-map-datasets numeric parsing', () => {
  it('recomputes parsed numeric values for normalized draft rows', () => {
    const row = AdvancedMapDatasetDraftRowSchema.parse({
      ...referenceRows[0],
      value: '1.234,56',
      rawValue: '1.234,56',
      valueText: '1.234,56',
      source: 'manual',
      importedFrom: 'manual',
    });

    expect(row.parsedNumericValue).toBeCloseTo(1234.56);
    expect(row.isEmpty).toBe(false);
  });

  it('accepts grouped decimal values during CSV import and shows what was understood', () => {
    const result = parseAdvancedMapDatasetTextImport(
      ['siruta_code,value', '143450,"1.234,56"', '144928,1234.56'].join('\n'),
      referenceRows
    );

    expect(result.issues).toEqual([]);
    expect(result.importedCount).toBe(2);
    expect(result.rows).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ sirutaCode: '143450', valueNumber: '1234,56', parsedNumericValue: 1234.56, validationMessage: null }),
        expect.objectContaining({ sirutaCode: '144928', valueNumber: '1234,56', parsedNumericValue: 1234.56, validationMessage: null }),
      ])
    );
  });

  it('refuses an import whose value is not a number, naming the line', () => {
    const result = parseAdvancedMapDatasetTextImport(['siruta_code,value', '143450,"1,234.56"'].join('\n'), referenceRows);

    expect(result.issues).toEqual([{ rowIndex: 2, rowNumber: 2, message: '“1,234.56” is not a number' }]);
  });

  it('sends typed values as decimal strings', () => {
    const draft = AdvancedMapDatasetDraftSchema.parse({
      ...createEmptyAdvancedMapDatasetDraft('resource-1', referenceRows),
      title: 'Population',
      unit: 'people',
      rowsBySirutaCode: {},
      rows: [filled(referenceRows[0], '1.234,5'), filled(referenceRows[1], '12,5')],
    });

    expect(okPayload(validateAdvancedMapDatasetDraftForSave(draft)).rows).toEqual([
      { sirutaCode: '144928', valueNumber: '12.5', valueJson: null },
      { sirutaCode: '143450', valueNumber: '1234.5', valueJson: null },
    ]);
  });

  it('refuses to save text that is not a number and names every row', () => {
    const draft = AdvancedMapDatasetDraftSchema.parse({
      ...createEmptyAdvancedMapDatasetDraft('resource-1', referenceRows),
      title: 'Population',
      rowsBySirutaCode: {},
      rows: [filled(referenceRows[0], '12,5,3'), filled(referenceRows[1], 'n/a')],
    });

    const result = validateAdvancedMapDatasetDraftForSave(draft);

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect([...result.invalidSirutaCodes].sort()).toEqual(['143450', '144928']);
    expect(result.issues).toEqual(['2 values are not numbers']);
  });

  it('asks for a title in words the page can show', () => {
    const draft = AdvancedMapDatasetDraftSchema.parse({
      ...createEmptyAdvancedMapDatasetDraft('resource-1', referenceRows),
      rowsBySirutaCode: {},
      rows: [filled(referenceRows[0], '1')],
    });

    const result = validateAdvancedMapDatasetDraftForSave(draft);

    expect(result).toEqual({ ok: false, issues: ['Write a title: it is how you find the series in lists and maps.'], invalidSirutaCodes: [] });
  });

  it('round-trips a three-decimal value: load → save → CSV → re-import', () => {
    const draft = mapDatasetDetailToDraft('k', detail([{ sirutaCode: '100004', valueNumber: '1.234' }]), directory);
    expect(row(draft, '100004').valueNumber).toBe('1,234');
    expect(okPayload(validateAdvancedMapDatasetDraftForSave(draft)).rows[0].valueNumber).toBe('1.234');
    const lines = matchImportRows({ matrix: pasteToMatrix(serializeAdvancedMapDatasetRowsToCsv(draft.rows)), directory: directoryRows });
    expect(lines.find((l) => l.sirutaCode === '100004')?.display).toBe('1,234');
  });

  it('orders saved rows by name, not SIRUTA text', () => {
    const draft = mapDatasetDetailToDraft('k', detail([{ sirutaCode: '100004', valueNumber: '1' }]), directory);

    expect(draft.rows.map((each) => `${each.name}, ${each.countyName}`)).toEqual(['Ălmaș, Arad', 'Bârla, Argeș', 'Victoria, Brașov', 'Victoria, Iași']);
    expect(AdvancedMapDatasetDraftSchema.parse(draft).rows.map((each) => each.sirutaCode)).toEqual(draft.rows.map((each) => each.sirutaCode));
  });

  it('compares a saved value with the same number typed differently as unchanged', () => {
    const draft = mapDatasetDetailToDraft('k', detail([{ sirutaCode: '100004', valueNumber: '12.50' }]), directory);
    const typed = draft.rows.map((each) => (each.sirutaCode === '100004' ? { ...each, valueNumber: '12,5', rawValue: '12,5', valueText: '12,5', value: '12,5' } : each));
    const fromServer = draft.rows.map((each) => ({ ...each, valueNumber: apiNumberToDisplay(each.sirutaCode === '100004' ? '12.50' : null) }));

    expect(createComparableAdvancedMapDatasetRowsHash(typed)).toBe(createComparableAdvancedMapDatasetRowsHash(fromServer));
    expect(createComparableAdvancedMapDatasetDraftHash({ ...draft, rows: typed })).toBe(createComparableAdvancedMapDatasetDraftHash(draft));
  });

  it('hashes a draft the same before and after it is made serialisable', () => {
    const draft = mapDatasetDetailToDraft(
      'k',
      detail([{ sirutaCode: '100004', valueNumber: '7', valueJson: { type: 'text', value: { text: 'Notă' } } }]),
      directory
    );

    expect(createComparableAdvancedMapDatasetDraftHash(draft)).toBe(createComparableAdvancedMapDatasetDraftHash(toSerializableAdvancedMapDatasetDraft(draft)));
  });

  it('normalising an empty row does not parse a note', () => {
    const spy = vi.spyOn(AdvancedMapDatasetJsonItemSchema, 'safeParse');
    normalizeEmptyRows(3186);
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });

  it('names the export file after the title', () => {
    expect(getAdvancedMapDatasetExportFileName('Șomaj în 2025 (%)', 'csv')).toBe('somaj-in-2025.csv');
    expect(getAdvancedMapDatasetExportFileName('  ', 'json')).toBe('serie-de-date.json');
  });

  it('uses payload types as CSV column names when payload rows are present', () => {
    const draft = createEmptyAdvancedMapDatasetDraft('resource-1', referenceRows);

    const csv = serializeAdvancedMapDatasetRowsToCsv([
      {
        ...draft.rowsBySirutaCode['143450'],
        valueNumber: '10',
        rawValue: '10',
        valueText: '10',
        valueJson: {
          type: 'text',
          value: { text: 'Population note' },
        },
        payloadDraft: null,
      },
      {
        ...draft.rowsBySirutaCode['144928'],
        valueJson: {
          type: 'markdown',
          value: { markdown: 'Important _context_' },
        },
        payloadDraft: null,
      },
    ]);

    expect(csv).toBe(
      'siruta_code,value,text,markdown,name,county,cui,level\n'
      + '143450,10,Population note,,Sibiu,Sibiu,4270740,Municipiu resedinta de judet\n'
      + '144928,,,Important _context_,Miercurea Sibiului,Sibiu,4406266,Oras\n'
    );
  });

  it('derives payloadDraft from imported payload columns so the UI reflects imported payloads immediately', () => {
    const result = parseAdvancedMapDatasetTextImport(
      ['siruta_code,text', '143450,Imported note'].join('\n'),
      referenceRows
    );

    expect(result.issues).toEqual([]);
    expect(result.rows).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          sirutaCode: '143450',
          valueJson: {
            type: 'text',
            value: { text: 'Imported note' },
          },
          payloadDraft: {
            type: 'text',
            value: 'Imported note',
            linkLabel: '',
          },
        }),
      ])
    );
  });

  it('fails save validation when a row only has an invalid payload draft', () => {
    const draft = AdvancedMapDatasetDraftSchema.parse({
      ...createEmptyAdvancedMapDatasetDraft('resource-1', referenceRows),
      title: 'Population',
      unit: 'people',
      rowsBySirutaCode: {},
      rows: [
        {
          ...referenceRows[0],
          valueNumber: '',
          valueJson: null,
          payloadDraft: {
            type: 'link',
            value: 'notaurl',
            linkLabel: 'Example',
          },
          value: '',
          rawValue: '',
          valueText: '',
          source: 'manual',
          importedFrom: 'manual',
        },
      ],
    });

    const result = validateAdvancedMapDatasetDraftForSave(draft);

    expect(result.ok).toBe(false);
    if (result.ok) {
      return;
    }

    expect(result.issues).toContain('The note for Sibiu is not valid.');
  });
});

describe('advanced-map-datasets import merge', () => {
  const importReferenceRows: AdvancedMapDatasetReferenceRow[] = [
    ...referenceRows,
    {
      uatId: 'uat-3',
      cui: '4270999',
      sirutaCode: '143469',
      name: 'Cisnadie',
      levelName: 'Oras',
      countyName: 'Sibiu',
      countyCode: 'SB',
      isCounty: false,
    },
    {
      uatId: 'uat-4',
      cui: '4270888',
      sirutaCode: '143478',
      name: 'Talmaciu',
      levelName: 'Oras',
      countyName: 'Sibiu',
      countyCode: 'SB',
      isCounty: false,
    },
  ];

  function setRow(
    draft: AdvancedMapDatasetDraft,
    sirutaCode: string,
    valueNumber: string,
    valueJson: AdvancedMapDatasetDraft['rows'][number]['valueJson']
  ): AdvancedMapDatasetDraft {
    const rows = draft.rows.map((row) =>
      row.sirutaCode === sirutaCode
        ? AdvancedMapDatasetDraftRowSchema.parse({
            ...row,
            valueNumber,
            valueJson,
            payloadDraft: null,
            value: valueNumber,
            rawValue: valueNumber,
            valueText: valueNumber,
          })
        : row
    );

    return { ...draft, rows, rowsBySirutaCode: Object.fromEntries(rows.map((row) => [row.sirutaCode, row])) };
  }

  function createPopulatedDraft(): AdvancedMapDatasetDraft {
    const emptyDraft = {
      ...createEmptyAdvancedMapDatasetDraft('resource-import', importReferenceRows),
      title: 'Population',
    };

    return setRow(
      setRow(emptyDraft, '143450', '10', { type: 'text', value: { text: 'Note Sibiu' } }),
      '144928',
      '20',
      null
    );
  }

  function importText(draft: AdvancedMapDatasetDraft, text: string): AdvancedMapDatasetDraft {
    const result = parseAdvancedMapDatasetTextImport(text, importReferenceRows);
    expect(result.issues).toEqual([]);
    return mergeAdvancedMapDatasetClipboardRowsIntoDraft(draft, result.rows, 'import');
  }

  function savedRows(draft: AdvancedMapDatasetDraft) {
    const result = validateAdvancedMapDatasetDraftForSave(draft);
    if (!result.ok) {
      throw new Error(result.issues.join(' '));
    }

    return [...(result.payload.rows ?? [])].sort((left, right) => left.sirutaCode.localeCompare(right.sirutaCode));
  }

  it('changes only the UATs named in the import', () => {
    const draft = createPopulatedDraft();
    const importedDraft = importText(draft, 'siruta_code,value\n143469,99');

    expect(countAdvancedMapDatasetChangedRows(draft.rows, importedDraft.rows)).toBe(1);
    expect(savedRows(importedDraft)).toEqual([
      { sirutaCode: '143450', valueNumber: '10', valueJson: { type: 'text', value: { text: 'Note Sibiu' } } },
      { sirutaCode: '143469', valueNumber: '99', valueJson: null },
      { sirutaCode: '144928', valueNumber: '20', valueJson: null },
    ]);
  });

  it('applies the grid paste rules: number keeps the note, note clears the number, blank rows are ignored', () => {
    const draft = createPopulatedDraft();
    const importedDraft = importText(
      draft,
      ['siruta_code,value,text', '143450,15,', '144928,,Note Miercurea', '143469,,'].join('\n')
    );

    expect(countAdvancedMapDatasetChangedRows(draft.rows, importedDraft.rows)).toBe(2);
    expect(savedRows(importedDraft)).toEqual([
      { sirutaCode: '143450', valueNumber: '15', valueJson: { type: 'text', value: { text: 'Note Sibiu' } } },
      { sirutaCode: '144928', valueNumber: null, valueJson: { type: 'text', value: { text: 'Note Miercurea' } } },
    ]);
  });

  it('round-trips text, labelled link and markdown payloads through an exported CSV', () => {
    const draftWithPayloads = setRow(
      setRow(
        setRow(
          { ...createEmptyAdvancedMapDatasetDraft('resource-source', importReferenceRows), title: 'Payloads' },
          '143450',
          '1.5',
          { type: 'text', value: { text: 'Plain, with a comma' } }
        ),
        '144928',
        '',
        { type: 'link', value: { url: 'https://example.com/report', label: 'Report' } }
      ),
      '143469',
      '3',
      { type: 'markdown', value: { markdown: 'Some **bold** text' } }
    );
    // A draft stored before the import fix can hold its note only in the payload draft.
    const sourceRows = draftWithPayloads.rows.map((row) =>
      row.sirutaCode === '143478'
        ? {
            ...row,
            valueNumber: '4',
            value: '4',
            rawValue: '4',
            valueText: '4',
            parsedNumericValue: 4,
            payloadDraft: { type: 'text' as const, value: 'Legacy note', linkLabel: '' },
            valueJson: null,
          }
        : row
    );
    const sourceDraft = {
      ...draftWithPayloads,
      rows: sourceRows,
      rowsBySirutaCode: Object.fromEntries(sourceRows.map((row) => [row.sirutaCode, row])),
    };
    const exportedCsv = serializeAdvancedMapDatasetRowsToCsv(sourceDraft.rows);

    const targetDraft = { ...createEmptyAdvancedMapDatasetDraft('resource-target', importReferenceRows), title: 'Payloads' };
    const importedDraft = importText(targetDraft, exportedCsv);

    expect(countAdvancedMapDatasetChangedRows(targetDraft.rows, importedDraft.rows)).toBe(4);
    expect(savedRows(importedDraft)).toEqual(savedRows(sourceDraft));
    expect(savedRows(importedDraft)).toEqual([
      { sirutaCode: '143450', valueNumber: '1.5', valueJson: { type: 'text', value: { text: 'Plain, with a comma' } } },
      { sirutaCode: '143469', valueNumber: '3', valueJson: { type: 'markdown', value: { markdown: 'Some **bold** text' } } },
      { sirutaCode: '143478', valueNumber: '4', valueJson: { type: 'text', value: { text: 'Legacy note' } } },
      {
        sirutaCode: '144928',
        valueNumber: null,
        valueJson: { type: 'link', value: { url: 'https://example.com/report', label: 'Report' } },
      },
    ]);

    const legacyRow = sourceRows.find((row) => row.sirutaCode === '143478');
    expect(serializeAdvancedMapDatasetRowsToCsv(legacyRow ? [legacyRow] : [])).toBe(
      'siruta_code,value,text,name,county,cui,level\n143478,4,Legacy note,Talmaciu,Sibiu,4270888,Oras\n'
    );

    const exportedJson = JSON.parse(serializeAdvancedMapDatasetToJson(sourceDraft)) as AdvancedMapDatasetJsonExport;
    expect(exportedJson.rows.find((row) => row.siruta_code === '143478')).toMatchObject({
      value_number: '4',
      value_json: { type: 'text', value: { text: 'Legacy note' } },
    });
  });

  it('counts no change when the same data is imported again', () => {
    const draft = createPopulatedDraft();
    const exportedCsv = serializeAdvancedMapDatasetRowsToCsv(draft.rows);
    const importedDraft = importText(draft, exportedCsv);

    expect(countAdvancedMapDatasetChangedRows(draft.rows, importedDraft.rows)).toBe(0);
    expect(savedRows(importedDraft)).toEqual(savedRows(draft));
  });

  it('counts no change when a value comes back written the Romanian way', () => {
    const draft = setRow(createPopulatedDraft(), '143469', '12.5', null);
    const importedDraft = importText(draft, 'siruta_code,value\n143469,"12,5"');

    expect(countAdvancedMapDatasetChangedRows(draft.rows, importedDraft.rows)).toBe(0);
  });

  it('exports the value the field shows to CSV and the API value to JSON', () => {
    const draft = setRow(createPopulatedDraft(), '143469', '1.234,5', null);

    expect(serializeAdvancedMapDatasetRowsToCsv(draft.rows)).toContain('143469,"1234,5",');
    const exported = JSON.parse(serializeAdvancedMapDatasetToJson(draft)) as AdvancedMapDatasetJsonExport;
    expect(exported.rows.find((each) => each.siruta_code === '143469')?.value_number).toBe('1234.5');
  });

  it('saves the note the editor shows when only the payload draft holds it', () => {
    const draft = createPopulatedDraft();
    const staleRows = draft.rows.map((row) =>
      row.sirutaCode === '143469'
        ? {
            ...row,
            valueNumber: '5',
            value: '5',
            rawValue: '5',
            valueText: '5',
            parsedNumericValue: 5,
            payloadDraft: { type: 'text' as const, value: 'Shown note', linkLabel: '' },
            valueJson: null,
          }
        : row.sirutaCode === '144928'
          ? {
              ...row,
              valueNumber: '',
              value: '',
              rawValue: '',
              valueText: '',
              parsedNumericValue: null,
              payloadDraft: { type: 'markdown' as const, value: 'Only a note', linkLabel: '' },
              valueJson: null,
            }
          : row
    );
    const staleDraft = { ...draft, rows: staleRows, rowsBySirutaCode: Object.fromEntries(staleRows.map((row) => [row.sirutaCode, row])) };

    expect(savedRows(staleDraft)).toEqual([
      { sirutaCode: '143450', valueNumber: '10', valueJson: { type: 'text', value: { text: 'Note Sibiu' } } },
      { sirutaCode: '143469', valueNumber: '5', valueJson: { type: 'text', value: { text: 'Shown note' } } },
      { sirutaCode: '144928', valueNumber: null, valueJson: { type: 'markdown', value: { markdown: 'Only a note' } } },
    ]);
  });
});
