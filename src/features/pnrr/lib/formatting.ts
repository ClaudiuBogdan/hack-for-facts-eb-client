import { formatCurrency, formatNumber } from '@/lib/utils'
import type { Currency } from '@/schemas/charts'
import type { PnrrExchangeRates } from '@/schemas/pnrr-live'

/** The currency the reader chose and the release's rates, null when the API has none. */
export type PnrrCurrencyChoice = {
  readonly currency: Currency
  readonly rates: PnrrExchangeRates | null
}

/**
 * An amount in the chosen currency, always with the unit it is in: without
 * rates it stays as published, national totals in euros, projects in lei.
 */
export function convertPnrrValue(
  amount: number,
  { currency, rates }: PnrrCurrencyChoice,
  source: 'RON' | 'EUR' = 'RON',
): { readonly amount: number; readonly currency: Currency } {
  if (source === currency || !rates) return { amount, currency: source }
  const lei = source === 'EUR' ? amount * rates.ronPerEur : amount
  if (currency === 'RON') return { amount: lei, currency }
  return { amount: lei / (currency === 'EUR' ? rates.ronPerEur : rates.ronPerUsd), currency }
}

/** A project amount, published in lei, in the chosen currency. */
export function formatPnrrCurrency(
  listedFundingRon: number,
  choice: PnrrCurrencyChoice,
  notation: 'standard' | 'compact' = 'compact',
): string {
  const { amount, currency } = convertPnrrValue(listedFundingRon, choice)
  return formatCurrency(amount, notation, currency)
}

export function formatPnrrPercentage(value: number): string {
  return `${formatNumber(value)}%`
}
