// Number formats for share images: short money (mld./mil.) and whole counts, per locale.
import type { ShareImageLocale } from './parts'

const LOCALE_TAG: Record<ShareImageLocale, string> = { ro: 'ro-RO', en: 'en-GB' }
const UNITS: Record<ShareImageLocale, { readonly billion: string; readonly million: string; readonly currency: string }> = {
  ro: { billion: 'mld.', million: 'mil.', currency: 'lei' },
  en: { billion: 'bn', million: 'm', currency: 'RON' },
}

function decimals(value: number, digits: number, locale: ShareImageLocale): string {
  return new Intl.NumberFormat(LOCALE_TAG[locale], { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(value)
}

/** Number and unit are joined by no-break spaces, so they never wrap apart. 30.828.147.506 → "30,83 mld. lei" (ro) / "30.83 bn RON" (en); under a million, the whole amount. */
export function shortMoney(amount: number, locale: ShareImageLocale, { signed = false }: { readonly signed?: boolean } = {}): string {
  const unit = UNITS[locale]
  const sign = amount < 0 ? '−' : signed && amount > 0 ? '+' : ''
  const value = Math.abs(amount)
  if (value >= 1e9) return `${sign}${decimals(value / 1e9, 2, locale)}\u00a0${unit.billion}\u00a0${unit.currency}`
  if (value >= 1e6) return `${sign}${decimals(value / 1e6, value >= 1e8 ? 1 : 2, locale)}\u00a0${unit.million}\u00a0${unit.currency}`
  return `${sign}${decimals(Math.round(value), 0, locale)}\u00a0${unit.currency}`
}

/** 6701 → "6.701" (ro) / "6,701" (en). */
export function wholeNumber(value: number, locale: ShareImageLocale): string {
  return decimals(Math.round(value), 0, locale)
}
