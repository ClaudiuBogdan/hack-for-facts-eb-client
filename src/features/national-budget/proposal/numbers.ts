import { i18n } from '@lingui/core'
import { t } from '@lingui/core/macro'
import type { Base, Kind } from './api/proposal'

const formats = new Map<string, Intl.NumberFormat>()

export function number(value: number, precision = 2): string {
  const language = i18n.locale === 'en' ? 'en-GB' : 'ro-RO'
  const key = language + precision
  if (!formats.has(key)) {
    formats.set(key, new Intl.NumberFormat(language, { minimumFractionDigits: precision, maximumFractionDigits: precision }))
  }
  return formats.get(key)!.format(value)
}

export const sign = (n: number) => (n > 0 ? '+' : n < 0 ? '−' : '')
export const billion = (n: number) => number(n / 1e9)
// Zero must remain distinguishable from small non-zero allocations when
// comparing values at a single scale. Pass the sign separately for differences.
export const inBillions = (n: number) => (n > 0 && n < 10_000_000 ? '<' + number(0.01) : billion(n))
export const exact = (n: number) => (i18n.locale === 'en' ? `RON ${number(n, 0)}` : `${number(n, 0)} lei`)

export function amount(n: number) {
  if (Math.abs(n) < 1e6) return exact(n)
  if (Math.abs(n) < 1e9) return i18n.locale === 'en' ? `RON ${number(n / 1e6)}m` : `${number(n / 1e6)} mil. lei`
  return i18n.locale === 'en' ? `RON ${billion(n)}bn` : `${billion(n)} mld. lei`
}

export function percent(n: number | null, signed = true) {
  if (n === null) return '—'
  const magnitude = Math.abs(n)
  const value = magnitude > 0 && magnitude < 0.01 ? '<' + number(0.01) : number(magnitude)
  return (signed ? sign(n) : '') + value + '%'
}

export function reference(base: Base) {
  if (base === 'old27') return t`Prognoza pentru 2027 din legea pe 2026`
  return base === 'initial26' ? t`Bugetul inițial pe 2026` : t`Estimarea pe 2026`
}

// Short names fit in the selector. In the headline, spell out what was estimated.
export function comparisonLabel(base: Base) {
  return base === 'prelim26' ? t`cheltuielile estimate pentru 2026` : reference(base).toLowerCase()
}

export function axisName(axis: Kind) {
  return axis === 'domain' ? t({ message: 'Domenii', context: 'spending purposes' }) : t`Instituții`
}

export function referenceNote(base: Base) {
  if (base === 'old27') return t`Compari două propuneri de sume pentru același an. Prima era o prognoză publicată în martie 2026.`
  if (base === 'initial26') return t`Compari proiectul cu sumele aprobate în martie 2026, înainte de rectificări.`
  return t`Compari proiectul cu cât se estima că se va cheltui în tot anul 2026, la depunerea proiectului.`
}

export function tone(n: number) {
  return n > 0 ? 'text-primary dark:text-blue-300' : n < 0 ? 'text-[#b12c48] dark:text-rose-300' : 'text-foreground/70'
}
