/**
 * The group page's URL search: the entity page's own keys where both pages have the key
 * (`src/components/entities/validation.ts`), narrowed to the values this page reads (a year as a whole number, the principal or
 * detailed report, in total or per inhabitant, transfers left out or not), plus `name` and `map`. Every key drops a value it
 * cannot read, so a hand-typed address shows the defaults instead of failing.
 * Spec: docs/superpowers/specs/2026-12-05-entity-groups-design.md.
 */
import { z } from 'zod'

import { CHALLENGE_ENTITY_MAP_PREVIEW_KEYS, DEFAULT_CHALLENGE_ENTITY_MAP_PREVIEW_KEY } from '@/features/challenges/components/analysis/challenge-entity-map-preview-keys'
import type { ChallengeEntityMapPreviewKey } from '@/features/challenges/components/analysis/challenge-entity-public-maps'
import { lazySchema, type LazyOutput } from '@/lib/route-contract'
import { monthSearchValue } from '@/lib/router-search'
import { DEFAULT_SELECTED_YEAR, defaultYearRange } from '@/schemas/chart-defaults'
import type { TMonth, TQuarter } from '@/schemas/reporting'
import { cleanGroupName } from './group-address'

// The same values as the entity page's regexes (`^(0[1-9]|1[0-2])$`, `^Q[1-4]$`), as lists so the types are exact.
const MONTHS = ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11', '12'] as const satisfies readonly TMonth[]
const QUARTERS = ['Q1', 'Q2', 'Q3', 'Q4'] as const satisfies readonly TQuarter[]
const REPORT_TYPES = ['PRINCIPAL_AGGREGATED', 'DETAILED'] as const satisfies readonly GroupReportType[]
const MEASURES = ['total', 'per_capita'] as const satisfies readonly GroupMeasure[]

/** The router reads `?name=2024` as the number 2024 (its search values are JSON): a number is a name too. */
const nameSearchValue = (value: unknown): unknown => (typeof value === 'number' && Number.isFinite(value) ? String(value) : value)

// Built on first use, as every route contract (docs/route-contracts.md); a key it cannot read is dropped, never a 500.
export const groupSearchSchema = lazySchema(
  () =>
    z.object({
      lang: z.enum(['ro', 'en']).optional().catch(undefined),
      period: z.enum(['YEAR', 'MONTH', 'QUARTER']).optional().catch(undefined),
      year: z.coerce.number().int().min(defaultYearRange.start).max(defaultYearRange.end).optional().catch(undefined),
      // The router reads `?month=10` as the number 10: back to two digits.
      month: z.preprocess(monthSearchValue, z.enum(MONTHS)).optional().catch(undefined),
      quarter: z.enum(QUARTERS).optional().catch(undefined),
      // Only the values the page reads: any other is dropped, so the address never says what the page does not show.
      report_type: z.enum(REPORT_TYPES).optional().catch(undefined),
      normalization: z.enum(MEASURES).optional().catch(undefined),
      name: z.preprocess(nameSearchValue, z.string()).optional().catch(undefined),
      map: z.enum(CHALLENGE_ENTITY_MAP_PREVIEW_KEYS).optional().catch(undefined),
      // The entity page's key, its one value this page reads: transfers left out of expenses. Absent: included.
      transferFilter: z.enum(['no-transfers']).optional().catch(undefined),
    }),
  { dropUnreadableKeys: true },
)

export type GroupSearch = LazyOutput<typeof groupSearchSchema>

export type GroupReportType = 'PRINCIPAL_AGGREGATED' | 'DETAILED'
export type GroupMeasure = 'total' | 'per_capita'

export type GroupView = {
  readonly name: string | null
  readonly year: number
  readonly periodType: 'YEAR' | 'QUARTER' | 'MONTH'
  readonly quarter: TQuarter
  readonly month: TMonth
  readonly reportType: GroupReportType
  readonly measure: GroupMeasure
  readonly mapKey: ChallengeEntityMapPreviewKey
  /** Transfers to other budgets (51.01, 51.02) left out of the expenses card and the breakdown. */
  readonly excludeTransfers: boolean
}

/** The page's view of a parsed search: each key's value, or the page's default where the address has none. */
export function readGroupView(search: GroupSearch): GroupView {
  return {
    name: cleanGroupName(search.name),
    year: search.year ?? DEFAULT_SELECTED_YEAR,
    periodType: search.period ?? 'YEAR',
    quarter: search.quarter ?? 'Q1',
    month: search.month ?? '01',
    reportType: search.report_type ?? 'PRINCIPAL_AGGREGATED',
    measure: search.normalization ?? 'total',
    mapKey: search.map ?? DEFAULT_CHALLENGE_ENTITY_MAP_PREVIEW_KEY,
    excludeTransfers: search.transferFilter === 'no-transfers',
  }
}
