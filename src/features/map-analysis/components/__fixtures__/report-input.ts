import type { MapAnalysisInput, ReportGroupRow, ReportPlace, ReportSeries, ReportVector } from '../../model/input'
import { buildReportVector } from '../../model/report-model'

/**
 * A small map for the report's tests, in the shape a host builds: 40 UATs with a money total (three far above the
 * rest), their population, a grouped series of four groups (the map's active one, as on the TEST map) and a series with
 * zeros. Codes are short and made up.
 */

function series(id: string, overrides: Partial<Omit<ReportSeries, 'definition'>> & { readonly definition?: Record<string, unknown> } = {}): ReportSeries {
  const { definition, ...rest } = overrides
  return {
    id,
    label: id,
    unit: 'RON',
    domain: 'uat',
    ...rest,
    definition: { id, type: 'line-items-aggregated-yearly', filter: { normalization: 'total' }, ...definition } as unknown as ReportSeries['definition'],
  }
}

export const UAT_KEYS = Array.from({ length: 40 }, (_, index) => String(1001 + index))

/**
 * 37 values from 100 to 136, then 160, 180 and 250: Q1 = 109.75, Q3 = 129.25, IQR = 19.5 on raw values (max ÷ min is
 * 2.5, so the series' own scale is linear). Unusual above: 3 for k = 1.5 (fence 158.5), 2 for k = 2 (168.25) and for
 * k = 2.5 (178), 1 for k = 3 (187.75).
 */
export const EXPENSE_VALUES = [...Array.from({ length: 37 }, (_, index) => 100 + index), 160, 180, 250]

function vectorOf(keys: readonly string[], values: readonly number[]): ReportVector {
  return buildReportVector(new Map(keys.map((key, index) => [key, String(values[index])])))
}

const GROUP_IDS = ['north', 'south', 'east', 'west']

function groupRows(): ReportGroupRow[] {
  return GROUP_IDS.map((id, index) => {
    const members = UAT_KEYS.slice(index * 10, index * 10 + 10)
    return {
      id,
      label: `Zona ${id}`,
      value: members.reduce((sum, key) => sum + EXPENSE_VALUES[UAT_KEYS.indexOf(key)]!, 0),
      status: 'complete',
      membersWithValue: members.length,
      memberCount: members.length,
      members: members.map((key) => ({ key, value: EXPENSE_VALUES[UAT_KEYS.indexOf(key)] })).sort((a, b) => (b.value ?? 0) - (a.value ?? 0)),
    }
  })
}

export function reportInput(overrides: Partial<MapAnalysisInput> = {}): MapAnalysisInput {
  const rows = groupRows()
  const zeros = UAT_KEYS.map((_, index) => (index < 3 ? 0 : 10 ** (1 + (index / 39) * 3)))
  return {
    series: [
      series('expenses-metro', { label: 'Cheltuieli pe zone', domain: 'group', definition: { type: 'map-grouped-value-series', sourceSeriesId: 'expenses' } }),
      series('expenses', { label: 'Cheltuieli', period: '2025' }),
      series('population', { label: 'Populație', unit: 'loc.', definition: { type: 'geojson-dataset-series' } }),
      series('with-zeros', { label: 'Investiții' }),
    ],
    activeSeriesId: 'expenses-metro',
    vectors: new Map([
      ['expenses-metro', vectorOf(GROUP_IDS, rows.map((row) => row.value!))],
      ['expenses', vectorOf(UAT_KEYS, EXPENSE_VALUES)],
      ['population', vectorOf(UAT_KEYS, EXPENSE_VALUES.map((value, index) => value * 20 + (index % 7) * 15))],
      ['with-zeros', vectorOf(UAT_KEYS, zeros)],
    ]),
    uatMeta: new Map<string, ReportPlace>(UAT_KEYS.map((key, index) => [key, { name: `Localitatea ${index + 1}`, county: index % 2 === 0 ? 'Cluj' : 'Arad' }])),
    groups: { workspaceLabel: 'Zone de test', rows },
    classBand: {
      kind: 'classes',
      classes: [
        { id: 'low', min: 0, max: 130, color: '#fde68a', label: 'sub 130' },
        { id: 'high', min: 130, max: null, color: '#b91c1c', label: 'peste 130' },
      ],
    },
    hasValueFilters: true,
    sourceLabel: 'Sursa: test',
    ...overrides,
  }
}
