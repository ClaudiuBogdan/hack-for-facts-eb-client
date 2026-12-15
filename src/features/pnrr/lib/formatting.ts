import { formatCurrency, formatNumber } from '@/lib/utils'
import type { Currency } from '@/schemas/charts'

/** Fixed display rates. National indicators are in EUR, project amounts in RON. */
export const PNRR_ESTIMATED_RON_PER_UNIT: Readonly<Record<Currency, number>> = {
  RON: 1,
  EUR: 5,
  USD: 4.44,
}

export function convertPnrrValue(
  amount: number,
  currency: Currency,
  source: 'RON' | 'EUR' = 'RON',
): number {
  if (source === currency) return amount
  return (amount * PNRR_ESTIMATED_RON_PER_UNIT[source]) / PNRR_ESTIMATED_RON_PER_UNIT[currency]
}

/**
 * Format source-native MIPE project values using the fixed display estimate.
 * These values are presentation conversions, not authoritative source facts.
 */
export function formatPnrrCurrency(
  listedFundingRon: number,
  currency: Currency,
  notation: 'standard' | 'compact' = 'compact',
): string {
  return formatCurrency(
    convertPnrrValue(listedFundingRon, currency),
    notation,
    currency,
  )
}

export function formatPnrrPercentage(value: number): string {
  return `${formatNumber(value)}%`
}
