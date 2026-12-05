import { describe, expect, it } from 'vitest';
import {
  AdvancedMapDatasetDraftRowSchema,
  AdvancedMapDatasetDraftSchema,
  createEmptyAdvancedMapDatasetDraft,
  type AdvancedMapDatasetDraft,
  type AdvancedMapDatasetReferenceRow,
} from '@/features/advanced-map-datasets/types';
import { mergeAdvancedMapDatasetClipboardRowsIntoDraft } from './clipboard';
import {
  countAdvancedMapDatasetChangedRows,
  hydrateAdvancedMapDatasetDraftWithReferenceRows,
  parseAdvancedMapDatasetTextImport,
  parseDatasetValueText,
  serializeAdvancedMapDatasetRowsToCsv,
  serializeAdvancedMapDatasetToJson,
  validateAdvancedMapDatasetDraftForSave,
  type AdvancedMapDatasetJsonExport,
} from './draft';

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
    expect(hydratedDraft.rows[0]).toMatchObject({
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
  it('parses grouped decimal formats without accepting malformed mixed separators', () => {
    expect(parseDatasetValueText('1.234,56')).toBeCloseTo(1234.56);
    expect(parseDatasetValueText('1,234.56')).toBeCloseTo(1234.56);
    expect(parseDatasetValueText('-1.234,56')).toBeCloseTo(-1234.56);
    expect(parseDatasetValueText('1,2.3')).toBeNull();
    expect(parseDatasetValueText('1.2,3')).toBeNull();
  });

  it('recomputes parsed numeric values for normalized draft rows', () => {
    const row = AdvancedMapDatasetDraftRowSchema.parse({
      ...referenceRows[0],
      value: '1,234.56',
      rawValue: '1,234.56',
      valueText: '1,234.56',
      source: 'manual',
      importedFrom: 'manual',
    });

    expect(row.parsedNumericValue).toBeCloseTo(1234.56);
    expect(row.isEmpty).toBe(false);
  });

  it('accepts grouped decimal values during CSV import', () => {
    const result = parseAdvancedMapDatasetTextImport(
      ['siruta_code,value', '143450,"1.234,56"', '144928,"1,234.56"'].join('\n'),
      referenceRows
    );

    expect(result.issues).toEqual([]);
    expect(result.importedCount).toBe(2);
    expect(result.rows).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          sirutaCode: '143450',
          parsedNumericValue: 1234.56,
          validationMessage: null,
        }),
        expect.objectContaining({
          sirutaCode: '144928',
          parsedNumericValue: 1234.56,
          validationMessage: null,
        }),
      ])
    );
  });

  it('keeps save validation and payload conversion aligned with grouped decimal parsing', () => {
    const draft = AdvancedMapDatasetDraftSchema.parse({
      ...createEmptyAdvancedMapDatasetDraft('resource-1', referenceRows),
      title: 'Population',
      unit: 'people',
      rowsBySirutaCode: {},
      rows: [
        {
          ...referenceRows[0],
          valueNumber: '1.234,56',
          valueJson: null,
          value: '1.234,56',
          rawValue: '1.234,56',
          valueText: '1.234,56',
          source: 'manual',
          importedFrom: 'manual',
        },
        {
          ...referenceRows[1],
          valueNumber: '1,234.56',
          valueJson: null,
          value: '1,234.56',
          rawValue: '1,234.56',
          valueText: '1,234.56',
          source: 'manual',
          importedFrom: 'manual',
        },
      ],
    });

    const result = validateAdvancedMapDatasetDraftForSave(draft);

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }

    expect(result.payload.rows).toEqual([
      { sirutaCode: '143450', valueNumber: '1.234,56', valueJson: null },
      { sirutaCode: '144928', valueNumber: '1,234.56', valueJson: null },
    ]);
  });

  it('uses payload types as CSV column names when payload rows are present', () => {
    const draft = createEmptyAdvancedMapDatasetDraft('resource-1', referenceRows);

    const csv = serializeAdvancedMapDatasetRowsToCsv([
      {
        ...draft.rows[0],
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
        ...draft.rows[1],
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

    expect(result.issues).toContain('Row for Sibiu must contain a valid payload.');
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
      value_number: 4,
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
