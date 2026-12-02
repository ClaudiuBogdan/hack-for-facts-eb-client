import { buyerSeriesSchema, type BuyerField } from './graphql/procurement-buyer-queries'
import { DIRECT_COMPARABLE_FROM } from '../lib/home-model'

/**
 * The distinct parties per calendar year since 2019 on one side of the direct
 * purchases — the institutions that bought from a firm (`distinctAuthorities`,
 * the supplier page), the firms an institution bought from
 * (`distinctSuppliers`, the institution page). One series, none of its
 * figures naming a party.
 *
 * Read as a request of its own after SEAP's cutoff, under its own short
 * deadline: the chart is an extra, so a late, failed or malformed answer
 * leaves it out and never fails the profile or marks it partial.
 */

/** The read's own deadline: the profile never waits long for it. */
export const PARTY_YEARS_DEADLINE_MS = 2_500

export type PartyYearsMeasure = 'distinctAuthorities' | 'distinctSuppliers'

/** Each year's distinct count, oldest first; only the years the series names. */
export type PartyYears = readonly { readonly year: number; readonly count: number }[]

/**
 * The series' field. The year in progress stops at `partThrough` (SEAP's cutoff month): a distinct count cannot be cut
 * after the read. Without a cutoff, complete years only.
 */
export function partyYearFields({
  alias,
  scope,
  measure,
  latest,
  partThrough,
}: {
  readonly alias: string
  /** The side the page stands on: `{ supplierCui }` or `{ authorityCui }`. */
  readonly scope: { readonly supplierCui: string } | { readonly authorityCui: string }
  readonly measure: PartyYearsMeasure
  readonly latest: number
  readonly partThrough: string | null
}): BuyerField[] {
  return [
    {
      alias,
      kind: 'series',
      scope: { ...scope, grain: 'direct_acquisition', from: `${DIRECT_COMPARABLE_FROM}-01`, to: partThrough ?? `${latest}-12` },
      args: `bucket: year, measure: ${measure}`,
    },
  ]
}

/** The answer's years, or null when it is missing or malformed: the page then leaves the chart out. */
export function partyYearsOf(raw: Readonly<Record<string, unknown>> | null, alias: string): PartyYears | null {
  if (!raw) return null
  const parsed = buyerSeriesSchema.safeParse(raw[alias] ?? [])
  if (!parsed.success) return null
  return (parsed.data[0]?.points ?? [])
    .flatMap((point) => (point.value !== null ? [{ year: Number(point.bucket), count: point.value }] : []))
    .sort((a, b) => a.year - b.year)
}
