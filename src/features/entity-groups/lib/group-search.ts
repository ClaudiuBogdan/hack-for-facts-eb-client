/**
 * The group page's URL search: the entity page's own keys and values where both pages have the key
 * (`src/components/entities/validation.ts`), plus `name` and `map`. Every key drops a value it cannot read, so a
 * hand-typed address shows the defaults instead of failing. Spec: docs/superpowers/specs/2026-12-05-entity-groups-design.md.
 */
import { z } from 'zod'

import { CHALLENGE_ENTITY_MAP_PREVIEW_KEYS, DEFAULT_CHALLENGE_ENTITY_MAP_PREVIEW_KEY } from '@/features/challenges/components/analysis/challenge-entity-map-preview-keys'
import type { ChallengeEntityMapPreviewKey } from '@/features/challenges/components/analysis/challenge-entity-public-maps'
import { lazySchema, type LazyOutput } from '@/lib/route-contract'
import { monthSearchValue } from '@/lib/router-search'
import { normalizationSchema } from '@/schemas/analytics-filter-search'
import { DEFAULT_SELECTED_YEAR, defaultYearRange } from '@/schemas/chart-defaults'
import { GqlReportTypeEnum, type TMonth, type TQuarter } from '@/schemas/reporting'
import { cleanGroupName } from './group-address'

// The same values as the entity page's regexes (`^(0[1-9]|1[0-2])$`, `^Q[1-4]$`), as lists so the types are exact.
const MONTHS = ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11', '12'] as const satisfies readonly TMonth[]
const QUARTERS = ['Q1', 'Q2', 'Q3', 'Q4'] as const satisfies readonly TQuarter[]

/** The router reads `?name=2024` as the number 2024 (its search values are JSON): a number is a name too. */
const nameSearchValue = (value: unknown): unknown => (typeof value === 'number' && Number.isFinite(value) ? String(value) : value)

// Built on first use, as every route contract (docs/route-contracts.md); a key it cannot read is dropped, never a 500.
export const groupSearchSchema = lazySchema(
  () =>
    z.object({
      lang: z.enum(['ro', 'en']).optional().catch(undefined),
      period: z.enum(['YEAR', 'MONTH', 'QUARTER']).optional().catch(undefined),
      year: z.coerce.number().min(defaultYearRange.start).max(defaultYearRange.end).optional().catch(undefined),
      // The router reads `?month=10` as the number 10: back to two digits.
      month: z.preprocess(monthSearchValue, z.enum(MONTHS)).optional().catch(undefined),
      quarter: z.enum(QUARTERS).optional().catch(undefined),
      report_type: GqlReportTypeEnum.optional().catch(undefined),
      normalization: normalizationSchema.schema().optional().catch(undefined),
      name: z.preprocess(nameSearchValue, z.string()).optional().catch(undefined),
      map: z.enum(CHALLENGE_ENTITY_MAP_PREVIEW_KEYS).optional().catch(undefined),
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
}

/** The page's view of a parsed search; a value the group page does not read (a secondary report, % of GDP) is its default. */
export function readGroupView(search: GroupSearch): GroupView {
  return {
    name: cleanGroupName(search.name),
    year: search.year ?? DEFAULT_SELECTED_YEAR,
    periodType: search.period ?? 'YEAR',
    quarter: search.quarter ?? 'Q1',
    month: search.month ?? '01',
    reportType: search.report_type === 'DETAILED' ? 'DETAILED' : 'PRINCIPAL_AGGREGATED',
    measure: search.normalization === 'per_capita' ? 'per_capita' : 'total',
    mapKey: search.map ?? DEFAULT_CHALLENGE_ENTITY_MAP_PREVIEW_KEY,
  }
}
