import { describe, expect, it } from 'vitest';
import { createEmptyAdvancedMapDatasetDraft, type AdvancedMapDatasetReferenceRow } from '@/features/advanced-map-datasets/types';
import { serializeAdvancedMapDatasetRowsToClipboardTsv } from './clipboard';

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

describe('advanced-map-datasets clipboard', () => {
  it('serializes the current table rows as TSV for spreadsheet paste', () => {
    const draft = createEmptyAdvancedMapDatasetDraft('resource-1', referenceRows);
    const tsv = serializeAdvancedMapDatasetRowsToClipboardTsv([
      {
        ...draft.rowsBySirutaCode['143450'],
        rawValue: '10',
        valueText: '10',
      },
      {
        ...draft.rowsBySirutaCode['144928'],
        rawValue: '',
        valueText: '',
      },
    ]);

    expect(tsv).toBe(
      'siruta_code\tvalue\tname\tcounty\tcui\n'
      + '143450\t10\tSibiu\tSibiu\t4270740\n'
      + '144928\t\tMiercurea Sibiului\tSibiu\t4406266\n'
    );
  });

  it('uses payload types as clipboard column names when payload rows are present', () => {
    const draft = createEmptyAdvancedMapDatasetDraft('resource-1', referenceRows);
    const tsv = serializeAdvancedMapDatasetRowsToClipboardTsv([
      {
        ...draft.rowsBySirutaCode['143450'],
        valueNumber: '10',
        rawValue: '10',
        valueText: '10',
        valueJson: {
          type: 'text',
          value: { text: 'Population note' },
        },
      },
      {
        ...draft.rowsBySirutaCode['144928'],
        valueJson: {
          type: 'link',
          value: {
            url: 'https://example.com',
            label: 'Source',
          },
        },
      },
    ]);

    expect(tsv).toBe(
      'siruta_code\tvalue\ttext\tlink\tname\tcounty\tcui\n'
      + '143450\t10\tPopulation note\t\tSibiu\tSibiu\t4270740\n'
      + '144928\t\t\t[Source](https://example.com)\tMiercurea Sibiului\tSibiu\t4406266\n'
    );
  });

  it('copies values as the field shows them', () => {
    const draft = createEmptyAdvancedMapDatasetDraft('resource-1', referenceRows);
    const rows = draft.rows.map((row) => ({ ...row, valueNumber: '12.5' }));

    expect(serializeAdvancedMapDatasetRowsToClipboardTsv(rows)).toContain('\t12,5\t');
  });
});
