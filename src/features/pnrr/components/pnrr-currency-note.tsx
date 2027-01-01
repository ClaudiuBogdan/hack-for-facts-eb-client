import { t } from '@lingui/core/macro'
import { getUserLocale } from '@/lib/utils'
import type { PnrrExchangeRates } from '@/schemas/pnrr-live'
import { usePnrrCurrency } from '../lib/usePnrrCurrency'

const numberLocale = () => (getUserLocale() === 'ro' ? 'ro-RO' : 'en-GB')

const formatRate = (rate: number) =>
  new Intl.NumberFormat(numberLocale(), { minimumFractionDigits: 4, maximumFractionDigits: 4 }).format(rate)

/** "2026 (January to November)" while the year's average is still open, "2026" once it is complete. */
function formatRatePeriod({ year, months }: PnrrExchangeRates): string {
  if (months === 12) return String(year)
  const month = (index: number) =>
    new Intl.DateTimeFormat(numberLocale(), { month: 'long', timeZone: 'UTC' }).format(Date.UTC(year, index, 1))
  const first = month(0)
  const last = month(months - 1)
  return months === 1 ? `${year} (${first})` : t`${year} (${first} to ${last})`
}

/** How the amounts on the page were converted; nothing when there is no rate, and so no conversion. */
export function PnrrCurrencyNote() {
  const { currency, rates } = usePnrrCurrency()
  if (!rates) return null

  const period = formatRatePeriod(rates)
  const euro = formatRate(rates.ronPerEur)
  const dollar = formatRate(rates.ronPerUsd)

  if (currency === 'EUR') {
    return t`MIPE reports national totals in EUR. Project amounts are converted at the National Bank's average rate for ${period}: ${euro} lei per euro.`
  }
  if (currency === 'RON') {
    return t`MIPE reports project amounts in lei. National totals are converted at the National Bank's average rate for ${period}: ${euro} lei per euro.`
  }
  return t`Amounts in dollars use the National Bank's average rates for ${period}: ${euro} lei per euro and ${dollar} lei per dollar.`
}
