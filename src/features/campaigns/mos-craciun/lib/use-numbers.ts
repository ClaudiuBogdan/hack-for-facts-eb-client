import { getUserLocale } from '@/lib/utils'

/** The page's numbers in the reader's own writing. */
export function useNumbers() {
  const locale: 'en' | 'ro' = getUserLocale() === 'en' ? 'en' : 'ro'
  const tag = locale === 'en' ? 'en-GB' : 'ro-RO'
  const write = (value: number, digits: number) => new Intl.NumberFormat(tag, { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(value)
  return { locale, whole: (value: number) => write(value, 0), decimal: (value: number, digits = 1) => write(value, digits), millions: (value: number, digits = 1) => write(value / 1e6, digits) }
}
