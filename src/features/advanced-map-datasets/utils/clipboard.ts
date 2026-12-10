import type { AdvancedMapDatasetDraftRow } from '@/features/advanced-map-datasets/types';
import {
  formatAdvancedMapDatasetJsonValue,
  getAdvancedMapDatasetPayloadTypes,
  getAdvancedMapDatasetRowNumberText,
} from '@/features/advanced-map-datasets/utils/draft';
import { tidyValue } from '@/features/advanced-map-datasets/utils/read-number';

function escapeTabularCell(value: string): string {
  return value.replace(/\r?\n/g, ' ').replace(/\t/g, ' ').trim();
}

export function serializeAdvancedMapDatasetRowsToClipboardTsv(
  rows: readonly Pick<
    AdvancedMapDatasetDraftRow,
    'sirutaCode' | 'valueNumber' | 'valueJson' | 'rawValue' | 'valueText' | 'value' | 'name' | 'countyName' | 'cui'
  >[]
): string {
  const payloadTypes = getAdvancedMapDatasetPayloadTypes(rows);
  const lines = [[
    'siruta_code',
    'value',
    ...payloadTypes,
    'name',
    'county',
    'cui',
  ].join('\t')];

  for (const row of rows) {
    lines.push(
      [
        escapeTabularCell(row.sirutaCode),
        escapeTabularCell(tidyValue(getAdvancedMapDatasetRowNumberText(row))),
        ...payloadTypes.map((payloadType) =>
          escapeTabularCell(
            row.valueJson?.type === payloadType ? formatAdvancedMapDatasetJsonValue(row.valueJson) : ''
          )
        ),
        escapeTabularCell(row.name),
        escapeTabularCell(row.countyName),
        escapeTabularCell(row.cui),
      ].join('\t')
    );
  }

  return `${lines.join('\n')}\n`;
}
