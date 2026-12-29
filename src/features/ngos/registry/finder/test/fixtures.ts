import { snapshot } from '../../test/fixtures'
import type { FinderPage, FinderRow, FinderSignal } from '../finder-api'
import type { SignalValue } from '../finder-contract'

/** One row of the finder and a page of them, as the API's contract writes them; every name is made up. */

export function signalsOf(registry: SignalValue, last: SignalValue, before: SignalValue, tax: SignalValue): readonly FinderSignal[] {
  const file = (year: number) => ({ kind: 'statement', fiscalYear: year, asOf: `${year + 1}-11-20`, source: 'finance_ministry', sourceUrl: `https://data.gov.ro/dataset/situatii_financiare_${year}` }) as const
  return [
    { kind: 'registry_status', value: registry, fiscalYear: null, asOf: '2026-09-20', source: 'ngo_register', sourceUrl: 'https://rnong.just.ro/registru-ong' },
    { ...file(2025), value: last },
    { ...file(2024), value: before },
    { kind: 'tax_registration', value: tax, fiscalYear: null, asOf: '2026-12-01', source: 'tax_office', sourceUrl: null },
  ]
}

export const incomeOf = (amounts: Readonly<Record<number, string | null>>, suspected: boolean | null = false): FinderRow['income'] =>
  Object.entries(amounts)
    .map(([year, amount]) => ({ fiscalYear: Number(year), amount, suspected, sourceUrl: `https://data.gov.ro/dataset/situatii_financiare_${year}`, sourceRowNumber: 1204 }))
    .sort((a, b) => b.fiscalYear - a.fiscalYear)

export function finderRow(overrides: Partial<FinderRow> = {}): FinderRow {
  return {
    id: 'g1',
    registryNumber: '12/A/2015',
    registrationDate: '2015-03-02',
    name: 'ASOCIATIA EXEMPLU VERDE',
    nameWithheld: false,
    category: 'association',
    status: 'Inregistrat',
    county: 'CLUJ',
    countyCode: 'CJ',
    locality: 'TURDA',
    cui: '12345678',
    conflicts: [],
    statementState: 'filed',
    income: incomeOf({ 2025: '412350', 2024: '388100', 2023: '291000' }),
    incomeTrend: 'rising',
    activity: 'active',
    activityReason: null,
    signals: [...signalsOf('registered', 'income_above_zero', 'income_above_zero', 'tax_active')],
    relation: null,
    outOfFocus: null,
    ...overrides,
  }
}

export function finderPage(rows: readonly FinderRow[], overrides: Partial<FinderPage> = {}): FinderPage {
  return {
    edges: rows.map((node) => ({ node })),
    pageInfo: { hasNextPage: false, endCursor: null },
    totalCount: rows.length,
    unclearCountyCount: null,
    withoutCodeCount: 0,
    outOfFocusCount: 0,
    counts: {
      county: [{ value: 'CJ', count: rows.length }],
      category: [{ value: 'association', count: rows.length }],
      status: [{ value: 'Inregistrat', count: rows.length }],
      activity: [{ value: 'active', count: rows.length }],
      relation: null,
    },
    loadedYears: [2025, 2024, 2023],
    snapshot: { ...snapshot, refreshOverdue: false },
    ...overrides,
  }
}
