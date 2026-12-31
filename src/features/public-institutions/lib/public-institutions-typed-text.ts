import { holdsValidCnp } from '@/lib/privacy/cnp'
import type { Selection } from './public-institutions-selection'

/**
 * Whether a selection holds text that someone may have typed: a search, a value that is not the kind of code its key
 * takes, a sort that is no column, or a valid personal code. The page reads such an address as it is; an answer for an
 * agent repeats none of it. A key without a kind here takes no text.
 */

/** The columns the API sorts the ranking by. */
const SORTED_BY: ReadonlySet<string> = new Set(['amount', 'total_amount', 'per_capita_amount', 'entity_name', 'entity_type', 'population', 'county_name', 'county_code'])

/** The keys whose values the route's schema takes from a closed list. */
const CLOSED_LISTS: ReadonlySet<string> = new Set(['type', 'account_category', 'report_type', 'normalization', 'currency', 'expense_types'])

const NUMBER = /^-?\d[\d.]{0,14}$/u
const PERIOD = /^\d{4}(?:-(?:\d{2}|Q[1-4]))?$/u
const KIND_OF: Readonly<Record<string, RegExp>> = {
  start: PERIOD,
  end: PERIOD,
  dates: PERIOD,
  entity_cuis: NUMBER,
  main_creditor_cui: NUMBER,
  uat_ids: NUMBER,
  report_ids: /^\d[\d-]{0,39}$/u,
  functional_codes: NUMBER,
  functional_prefixes: NUMBER,
  economic_codes: NUMBER,
  economic_prefixes: NUMBER,
  funding_source_ids: NUMBER,
  budget_sector_ids: NUMBER,
  program_codes: NUMBER,
  aggregate_min_amount: NUMBER,
  aggregate_max_amount: NUMBER,
  item_min_amount: NUMBER,
  item_max_amount: NUMBER,
  county_codes: /^[A-Z]{1,2}$/iu,
  regions: /^(?:Nord-(?:Est|Vest)|Sud(?:-(?:Est|Vest|Vest Oltenia|Muntenia))?|Vest|Centru|Bucure[sșş]ti(?: ?- ?Ilfov)?)$/iu,
  // The first words of `src/assets/entity-categories.json` and the facets of `src/assets/entity-tags.json`.
  entity_types: /^(?:(?:admin|finance|public_order|justice|defence|edu|health|social|culture|sport|environment|utilities)_[a-z_]{3,40}|uncategorized)$/u,
  tags: /^(?:coverage|funder|governance|kind|level|role|sector|service|uat)(?:::[a-z0-9_-]{1,40}){1,3}$/u,
}

function isCoded(key: string, value: unknown): boolean {
  const kind = KIND_OF[key]
  if (typeof value === 'string') return (!value.trim() && kind !== PERIOD) || CLOSED_LISTS.has(key) || (kind?.test(value) ?? false)
  if (Array.isArray(value)) return value.every((item) => isCoded(key, item))
  return typeof value !== 'object' || value === null || Object.entries(value).every(([name, item]) => isCoded(name, item))
}

export const isRankingColumn = (sortBy: string): boolean => SORTED_BY.has(sortBy)

export const isPeriod = (period: Selection['filter']['report_period']): boolean => isCoded('report_period', period)

export const holdsTypedText = ({ filter, sortBy, page, pageSize }: Pick<Selection, 'filter' | 'sortBy' | 'page' | 'pageSize'>): boolean =>
  !isRankingColumn(sortBy) || !isCoded('filter', filter) || holdsValidCnp(JSON.stringify([filter, page, pageSize]))
