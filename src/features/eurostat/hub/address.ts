import type { MetricId } from '@/features/eurostat/model'

/**
 * The dataset page each comparison opens on. Apart from `labels.ts`, whose words need an active language: the route
 * reads this in its loader, before there is one.
 */
export const COMPARISON_CODES: Readonly<Record<MetricId, string>> = {
  B9: 'GOV_10DD_EDPT1',
  GD: 'GOV_10DD_EDPT1',
  TR: 'GOV_10A_MAIN',
  TE: 'GOV_10A_MAIN',
  GF09: 'GOV_10A_EXP',
  GF07: 'GOV_10A_EXP',
  GF10: 'GOV_10A_EXP',
  GF02: 'GOV_10A_EXP',
  AROPE: 'ILC_PEPS01N',
  UNE: 'UNE_RT_A',
  PPS: 'TEC00114',
}

export function hasComparison(code: string): boolean {
  return Object.values(COMPARISON_CODES).includes(code)
}

/** What `/eurostat` held in its address while it was the comparison itself. */
const COMPARISON_FIELDS = ['indicator', 'peer', 'year', 'view'] as const

/** An address that asks for a comparison, not for the main page. */
export const asksForComparison = (search: Readonly<Record<string, unknown>>): boolean =>
  COMPARISON_FIELDS.some((field) => search[field] !== undefined)

/** Without a known indicator, the comparison that `/eurostat` opened on; its page reports the one it cannot use. */
export function comparisonCode(indicator: unknown): string {
  const known = Object.entries(COMPARISON_CODES).find(([id]) => id === indicator)
  return known ? known[1] : COMPARISON_CODES.B9
}
