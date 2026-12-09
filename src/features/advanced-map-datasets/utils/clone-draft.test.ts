import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { AdvancedMapDatasetDetail } from '@/features/advanced-map-datasets/api/schemas';
import { createAdvancedMapDatasetCloneDraft } from './clone-draft';

const source: AdvancedMapDatasetDetail = {
  id: 'dataset-1',
  userId: 'user-1',
  publicId: 'public-1',
  title: 'Șomaj',
  description: null,
  markdown: null,
  markdownText: null,
  unit: '%',
  visibility: 'public',
  rowCount: 2,
  referenceCount: 0,
  replacedAt: null,
  createdAt: '2026-12-01T09:00:00.000Z',
  updatedAt: '2026-12-01T10:00:00.000Z',
  rows: [
    { sirutaCode: '100004', valueNumber: '1.234', valueJson: null },
    { sirutaCode: '100013', valueNumber: '-12.50', valueJson: null },
  ],
};

/** The msgstr a catalogue gives a msgid (single-line entries). */
function catalogueText(locale: 'en' | 'ro', msgid: string): string | undefined {
  const catalogue = readFileSync(resolve(process.cwd(), `src/locales/${locale}/messages.po`), 'utf8');
  const entry = catalogue.split('\n\n').find((block) => block.includes(`\nmsgid ${JSON.stringify(msgid)}\n`));
  const msgstr = entry?.split('\n').find((line) => line.startsWith('msgstr '));
  return msgstr === undefined ? undefined : (JSON.parse(msgstr.slice('msgstr '.length)) as string);
}

describe('createAdvancedMapDatasetCloneDraft', () => {
  it('keeps the values in the form the field shows', () => {
    const draft = createAdvancedMapDatasetCloneDraft(source);

    expect(draft.rows.map((row) => [row.sirutaCode, row.valueNumber, row.parsedNumericValue])).toEqual([
      ['100004', '1,234', 1.234],
      ['100013', '-12,5', -12.5],
    ]);
  });

  it('names the copy after its source, in the reader’s language', () => {
    expect(createAdvancedMapDatasetCloneDraft(source).title).toBe('Șomaj (copy)');
    expect(catalogueText('en', '{title} (copy)')).toBe('{title} (copy)');
    expect(catalogueText('ro', '{title} (copy)')).toBe('{title} (copie)');
  });
});
