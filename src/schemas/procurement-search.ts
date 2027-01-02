import { z } from 'zod'
import type { ProcurementGrain } from './procurement'

/**
 * The search words of the explorer's old record list that its URL schema
 * (`procurement-hub.ts`) still reads from an old link, and the list's
 * defaults.
 */

const DEFAULT_GRAIN: ProcurementGrain = 'contracts'
const DEFAULT_SORT = 'date_desc' as const
const DEFAULT_PAGE = 1
const DEFAULT_PAGE_SIZE = 25

/**
 * How a multi-word `q` is read on the record list. Search-engine grains only —
 * the SQL-served `modifications` grain has one substring match and no mode.
 */
export const procurementQModeSchema = z.enum(['all', 'any', 'phrase'])
export type ProcurementQMode = z.infer<typeof procurementQModeSchema>

/**
 * `relevance` is BM25 from the search engine. It needs a `q` to rank against and
 * a search-served grain, so the hub scrubs it back to the default when either is
 * missing — the server rejects it rather than quietly answering in date order.
 */
export const procurementSortSchema = z.enum([
  'date_desc',
  'date_asc',
  'value_desc',
  'value_asc',
  'relevance',
])

export type ProcurementSort = z.infer<typeof procurementSortSchema>

/**
 * Coarse source filter (UI grouping). Maps to the prod source-system sets:
 * `elicitatie` → e-licitatie lanes, `seap` → SEAP/SICAP bulk lanes. TED is
 * raw-only (not projected into the procurement grains), so it is not a filter.
 */
export const procurementSourceSchema = z.enum(['elicitatie', 'seap'])

export type ProcurementSource = z.infer<typeof procurementSourceSchema>

/**
 * "Value quality" facet — user-facing categories over the data-layer value
 * resolution states (rules v2), aligned with the record display.
 */
export const procurementValueCategorySchema = z.enum([
  'accepted',
  'foreign',
  'invalid',
  // Grain-ambiguous values (frameworks moved to the record-kind facet; this
  // covers the value-trust axis only).
  'ambiguous',
  'conflict',
  'missing',
])

export type ProcurementValueCategory = z.infer<
  typeof procurementValueCategorySchema
>

/**
 * The record-kind facet (serving convention 2026-07-23): what a contract row
 * IS — an actual purchase vs a framework umbrella. Orthogonal to value
 * quality. Contracts grain only.
 */
export const procurementRecordKindSchema = z.enum(['purchases', 'frameworks'])

export type ProcurementRecordKindOption = z.infer<
  typeof procurementRecordKindSchema
>

export const PROCUREMENT_SEARCH_DEFAULTS = {
  grain: DEFAULT_GRAIN,
  sort: DEFAULT_SORT,
  page: DEFAULT_PAGE,
  pageSize: DEFAULT_PAGE_SIZE,
} as const satisfies {
  grain: ProcurementGrain
  sort: ProcurementSort
  page: number
  pageSize: number
}
