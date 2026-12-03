// Number formats for share images: short money (mld./mil.), whole counts and percentages, per locale.
import type { ShareImageLocale } from './parts'

const LOCALE_TAG: Record<ShareImageLocale, string> = { ro: 'ro-RO', en: 'en-GB' }
const UNITS: Record<ShareImageLocale, { readonly billion: string; readonly million: string }> = {
  ro: { billion: 'mld.', million: 'mil.' },
  en: { billion: 'bn', million: 'm' },
}

export type ShareCurrency = 'RON' | 'EUR' | 'USD'

/** The currency as the page writes it: lei in Romanian, the ISO code otherwise. */
function currencyWord(currency: ShareCurrency, locale: ShareImageLocale): string {
  return currency === 'RON' && locale === 'ro' ? 'lei' : currency
}

function decimals(value: number, digits: number, locale: ShareImageLocale): string {
  return new Intl.NumberFormat(LOCALE_TAG[locale], { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(value)
}

/**
 * Number and unit are joined by no-break spaces, so they never wrap apart. 30.828.147.506 → "30,83 mld. lei" (ro) /
 * "30.83 bn RON" (en); under a million, the whole amount. `digits` fixes the decimals of billions and millions.
 */
export function shortMoney(amount: number, locale: ShareImageLocale, { signed = false, currency = 'RON', digits, small }: { readonly signed?: boolean; readonly currency?: ShareCurrency; readonly digits?: number; readonly small?: number } = {}): string {
  const unit = UNITS[locale]
  const word = currencyWord(currency, locale)
  const sign = amount < 0 ? '−' : signed && amount > 0 ? '+' : ''
  const value = Math.abs(amount)
  if (value >= 1e9) return `${sign}${decimals(value / 1e9, digits ?? 2, locale)}\u00a0${unit.billion}\u00a0${word}`
  if (value >= 1e6) return `${sign}${decimals(value / 1e6, digits ?? (value >= 1e8 ? 1 : 2), locale)}\u00a0${unit.million}\u00a0${word}`
  // A small amount (a per-resident balance of −0,40 lei) keeps two decimals rather than reading „−0 lei".
  if (value > 0 && value < (small ?? 10)) return `${sign}${decimals(value, 2, locale)}\u00a0${word}`
  return `${sign}${decimals(Math.round(value), 0, locale)}\u00a0${word}`
}

/** 6701 → "6.701" (ro) / "6,701" (en). */
export function wholeNumber(value: number, locale: ShareImageLocale): string {
  return decimals(Math.round(value), 0, locale)
}

/** 0.1234 → "0,12%" (ro) / "0.12%" (en); `signed` adds "+" to a positive share. */
export function percent(value: number, locale: ShareImageLocale, { signed = false }: { readonly signed?: boolean } = {}): string {
  const sign = value < 0 ? '−' : signed && value > 0 ? '+' : ''
  return `${sign}${decimals(Math.abs(value), 2, locale)}%`
}
