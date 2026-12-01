/**
 * The live read for the front door's charts (`/procurement`), beside the
 * national picture and the categories (`procurement-home-api.ts`). Read in
 * the browser, never on the server render.
 *
 * ONE aliased request, naming no party: each year's procedure mix, the
 * direct purchases' months, and the year's direct purchases counted by value
 * band. The supplier reads (who wins, the concentration) are the analytics
 * page's own (`readRanking`, `readConcentration`), in the hooks.
 */
import { z } from 'zod'
import { graphqlQuery } from '@/lib/graphql/graphql-client'
import { homeBreakdownBlockSchema, homeSeriesBlockSchema, homeStatsBlockSchema } from './graphql/procurement-home-queries'
import { DIRECT_COMPARABLE_FROM } from '../lib/home-model'
import { PROCEDURE_FROM, VALUE_BANDS, bandCeiling, type TrendsRead, type ValueBand } from '../lib/home-trends'

const AWARDS = { grain: 'contract', recordKind: 'contract_award' } as const
const DIRECT = { grain: 'direct_acquisition' } as const

// Every block names the D6 state it was served under (`meta.disclosureKey`): the transport refuses an older one.
const BREAKDOWN = 'rankedBy buckets { key kind displayKind displayName recordCount valueSum shareOfScope } meta { disclosureKey }'
const SERIES = 'points { bucket value } meta { disclosureKey }'
const STATS = 'recordCount withValueCount valueAwardedSum meta { disclosureKey }'

const breakdowns = z.array(homeBreakdownBlockSchema)
const series = z.array(homeSeriesBlockSchema)
const stats = z.object({ blocks: z.array(homeStatsBlockSchema) })

/** The years the procedure mix is read for, through the page's year. */
export function procedureYears(year: number): readonly number[] {
  return Array.from({ length: Math.max(year - PROCEDURE_FROM + 1, 0) }, (_, index) => PROCEDURE_FROM + index)
}

const bandAlias = (index: number) => `b${index}`

export function procurementHomeTrendsQuery(years: readonly number[]): string {
  const scopes = ['months', ...years.map((year) => `p${year}`), ...VALUE_BANDS.map((_, index) => bandAlias(index))]
  const declarations = scopes.map((name) => `$${name}: ProcurementAnalysisScopeInput`)
  const procedures = years.map((year) => `p${year}: procurementBreakdown(scope: $p${year}, dimension: procedureType, topN: 12, rankBy: count) { ${BREAKDOWN} }`)
  const bands = VALUE_BANDS.map((_, index) => `${bandAlias(index)}: procurementStats(scope: $${bandAlias(index)}) { blocks { ${STATS} } }`)
  return `query ProcurementHomeTrends(${declarations.join(', ')}) {
    monthValue: procurementSeries(scope: $months, bucket: month, measure: valueAwardedSum) { ${SERIES} }
    monthCount: procurementSeries(scope: $months, bucket: month, measure: recordCount) { ${SERIES} }
    ${[...procedures, ...bands].join('\n    ')}
  }`
}

/** The trends answer as the page keeps it. */
export function mapProcurementHomeTrends(raw: Readonly<Record<string, unknown>>, year: number): TrendsRead {
  const counts = new Map((series.parse(raw.monthCount)[0]?.points ?? []).map((point) => [point.bucket, point.value ?? 0]))
  const values = new Map((series.parse(raw.monthValue)[0]?.points ?? []).map((point) => [point.bucket, point.value]))
  return {
    year,
    procedures: procedureYears(year).map((each) => ({
      year: each,
      rows: (breakdowns.parse(raw[`p${each}`] ?? [])[0]?.buckets ?? []).flatMap((bucket) =>
        bucket.kind === 'top' && bucket.key && (bucket.recordCount ?? 0) > 0 ? [{ key: bucket.key, count: bucket.recordCount ?? 0, share: bucket.shareOfScope }] : [],
      ),
    })),
    months: [...counts.keys()]
      .filter((month) => /^\d{4}-\d{2}$/u.test(month))
      .sort()
      .map((month) => ({ month, count: counts.get(month) ?? 0, value: values.get(month) ?? null })),
    bands: VALUE_BANDS.map((band, index): ValueBand => {
      const block = stats.parse(raw[bandAlias(index)]).blocks[0]
      return { ...band, count: block?.recordCount ?? null, value: block?.valueAwardedSum ?? null }
    }),
  }
}

export async function fetchProcurementHomeTrends(year: number, signal?: AbortSignal): Promise<TrendsRead> {
  const years = procedureYears(year)
  const variables: Record<string, unknown> = { months: { ...DIRECT, from: `${DIRECT_COMPARABLE_FROM}-01`, to: `${year + 1}-12` } }
  for (const each of years) variables[`p${each}`] = { ...AWARDS, year: each }
  VALUE_BANDS.forEach((band, index) => {
    const max = bandCeiling(band)
    variables[bandAlias(index)] = { ...DIRECT, year, valueMin: band.min, ...(max === null ? {} : { valueMax: max }) }
  })
  return mapProcurementHomeTrends(await graphqlQuery<Record<string, unknown>>(procurementHomeTrendsQuery(years), variables, { operationName: 'ProcurementHomeTrends', signal }), year)
}
