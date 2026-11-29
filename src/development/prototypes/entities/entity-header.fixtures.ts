/**
 * Real entities for the header prototype, picked by name length, read from the live API through the page's own
 * details hook. `?entity=<key>` picks one; the default is the longest real name, the case being decided.
 */
import { useSearch } from '@tanstack/react-router'
import type { EntityDetailsData } from '@/lib/api/entities'
import { useSuspenseQuery } from '@tanstack/react-query'
import { entityDetailsQueryOptions } from '@/lib/hooks/useEntityDetails'
import { toExecutionReportType, type GqlReportType } from '@/schemas/reporting'

export const HEADER_FIXTURE_KEYS = ['short', 'medium', 'long', 'xlong', 'word'] as const
export type HeaderFixtureKey = (typeof HEADER_FIXTURE_KEYS)[number]

type HeaderFixture = { readonly cui: string; readonly label: string; readonly nameOverride?: string }

export const HEADER_FIXTURES: Record<HeaderFixtureKey, HeaderFixture> = {
  short: { cui: '4267117', label: 'scurt' },
  medium: { cui: '4288080', label: 'mediu' },
  long: { cui: '4284134', label: 'lung' },
  xlong: { cui: '15318810', label: 'foarte lung' },
  // One 48-letter word with nowhere to break: the case that would push the page sideways.
  word: { cui: '4267117', label: 'un cuvânt', nameOverride: 'MUNICIPIULCONSTANTINOPOLITANIZATORULNOSTRUDETEST' },
}

const DEFAULT_FIXTURE: HeaderFixtureKey = 'xlong'

function isFixtureKey(value: unknown): value is HeaderFixtureKey {
  return typeof value === 'string' && (HEADER_FIXTURE_KEYS as readonly string[]).includes(value)
}

export function useHeaderFixture(): HeaderFixtureKey {
  const search = useSearch({ strict: false }) as Record<string, unknown>
  return isFixtureKey(search.entity) ? search.entity : DEFAULT_FIXTURE
}

export type HeaderEntity = Pick<EntityDetailsData, 'name' | 'cui' | 'is_uat' | 'is_territorial_executive' | 'uat' | 'annualPopulation'>

const YEAR_2025 = { type: 'YEAR', selection: { interval: { start: '2025', end: '2025' } } } as const

/**
 * The fixture's entity as the page loads it (year 2025, totals in RON), with its name overridden where the fixture
 * says. A suspense read, as the page's own: the server renders the name, so the prototype shows what a crawler and
 * the first paint get. Loading is the caller's `Suspense`; a failed read reaches the harness's error boundary.
 */
export function useHeaderEntity(): {
  readonly status: 'ready' | 'missing'
  readonly cui: string
  readonly name: string
  readonly countyName: string | null
  readonly entity: HeaderEntity | null
  readonly reportType?: GqlReportType
} {
  const fixture = HEADER_FIXTURES[useHeaderFixture()]
  const { data } = useSuspenseQuery(
    entityDetailsQueryOptions({ cui: fixture.cui, reportPeriod: YEAR_2025, normalization: 'total', currency: 'RON', inflation_adjusted: false }),
  )
  if (!data) return { status: 'missing', cui: fixture.cui, name: '', countyName: null, entity: null }
  const name = fixture.nameOverride ?? data.name
  return {
    status: 'ready',
    cui: fixture.cui,
    name,
    countyName: data.uat?.county_name?.trim() || null,
    entity: { ...data, name },
    reportType: toExecutionReportType(data.default_report_type),
  }
}
