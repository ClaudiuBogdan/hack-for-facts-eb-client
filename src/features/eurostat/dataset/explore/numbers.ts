import type { I18n } from '@lingui/core'

const PLAIN = /^([+-]?)(\d{1,15})(?:\.(\d+))?$/u
const MILLION = 1_000_000

/** A true minus, and none on a value that prints as zero. */
const signed = (negative: boolean, digits: string): string =>
  negative && /[1-9]/u.test(digits) ? `−${digits}` : digits

/** A calculated number, such as a tick or a class boundary. */
export const formatNumber = (i18n: I18n, value: number): string =>
  signed(value < 0, i18n.number(Math.abs(value), { maximumSignificantDigits: 12 }))

/** Where there is no room for every digit: millions and above are abbreviated. */
export const formatShort = (i18n: I18n, value: number): string =>
  Math.abs(value) < MILLION
    ? formatNumber(i18n, value)
    : signed(value < 0, i18n.number(Math.abs(value), { notation: 'compact', maximumSignificantDigits: 4 }))

/** A published value with every decimal the source wrote, in the reader's notation. */
export function formatDecimal(i18n: I18n, text: string): string {
  const match = PLAIN.exec(text)
  if (!match) return formatNumber(i18n, Number(text))
  const [, sign, whole, fraction] = match
  const point = i18n.locale === 'ro' ? ',' : '.'
  return signed(sign === '-', i18n.number(Number(whole)) + (fraction ? point + fraction : ''))
}
