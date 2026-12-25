// The words and numbers every data card shares: amounts, months, and the columns made of them.
import type { ShareImageLocale } from '../types'
import type { Column } from '../templates/kit/columns'

const NB = '\u00a0'
export type ShareCurrency = 'RON' | 'EUR' | 'USD'
export const MONTHS = {
  ro: ['ianuarie', 'februarie', 'martie', 'aprilie', 'mai', 'iunie', 'iulie', 'august', 'septembrie', 'octombrie', 'noiembrie', 'decembrie'],
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
} as const
export const SHORT_MONTHS = {
  ro: ['ian.', 'feb.', 'mar.', 'apr.', 'mai', 'iun.', 'iul.', 'aug.', 'sept.', 'oct.', 'nov.', 'dec.'],
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
} as const

/** One word for a size: beside the figure in full („milioane"), above a column short („mil."); in Romanian exactly one of it is „1 milion". */
const SIZES = {
  ro: { million: { one: 'milion', many: 'milioane', short: 'mil.' }, billion: { one: 'miliard', many: 'miliarde', short: 'mld.' } },
  en: { million: { one: 'million', many: 'million', short: 'm' }, billion: { one: 'billion', many: 'billion', short: 'bn' } },
} as const

/**
 * What is counted, after its number: in Romanian a whole one that ends in 20 to 99 or 00 takes „de" („145.725 de persoane", „152 de milioane",
 * „119 milioane"), one with decimals never („24,1 milioane"). One rule for every card. `words` as they are for a percent, for lei
 * („77.257 lei") and „la 1.000 de locuitori".
 */
export function linked(figure: string, words: string): string {
  const last = Number(figure.replace(/\D/gu, '')) % 100
  return !words || words === '%' || words === 'lei' || /^la\s/u.test(words) || figure.includes(',') || figure === '0' || (last >= 1 && last <= 19) ? words : `de ${words}`
}

type Amount = { readonly figure: string; readonly size: { readonly one: string; readonly many: string; readonly short: string } | null; readonly currency: string }

/**
 * An amount as a card writes it: three digits and a word from a million up („2,29" „miliarde" „lei"), whole and in full below
 * („77.257" „lei"). The page's „77,26 mii lei" and „10,88 mld." are for a table: at the size of a chat „mil." and „mld." look alike.
 */
function cardAmount(value: number, locale: ShareImageLocale, currency: ShareCurrency): Amount {
  const plain = Math.abs(value)
  const write = (part: number, options: Intl.NumberFormatOptions) => `${value < 0 ? '−' : ''}${new Intl.NumberFormat(locale === 'en' ? 'en-GB' : 'ro-RO', options).format(part)}`
  const word = currency === 'RON' && locale === 'ro' ? 'lei' : currency
  if (Math.round(plain) < 1e6) return { figure: write(plain, { maximumFractionDigits: plain < 1 ? 2 : 0 }), size: null, currency: word }
  // Rounded first: 999.6 million is one billion.
  const rounded = Number(plain.toPrecision(3))
  const size = rounded >= 1e9 ? 'billion' : 'million'
  return { figure: write(rounded / (size === 'billion' ? 1e9 : 1e6), { maximumSignificantDigits: 3 }), size: SIZES[locale][size], currency: word }
}

/** The large figure and the words beside it: „2,29" „miliarde de lei", „152" „de milioane de lei", „77.257" „lei". */
export function figureWords(value: number, locale: ShareImageLocale, currency: ShareCurrency): { readonly figure: string; readonly unit: string } {
  const { figure, size, currency: word } = cardAmount(value, locale, currency)
  if (!size) return { figure, unit: word }
  const count = figure === '1' ? size.one : size.many
  return { figure, unit: locale === 'ro' ? `${linked(figure, count)} de ${word}` : `${count} ${word}` }
}

const SCALES = [{ size: 'billion', of: 1e9 }, { size: 'million', of: 1e6 }, { size: null, of: 1 }] as const

/** Halves go up, as a reader rounds them and not as a computer holds them: „0,985" is „0,99". */
const rounded = (value: number, digits: number) => Number(`${Math.round(Number(`${Number(value.toPrecision(12))}e${digits}`))}e-${digits}`)
const decimalsOf = (value: number) => String(Number(value.toPrecision(3))).split('.')[1]?.length ?? 0

/**
 * How the amounts of one row are written: all in the unit of the largest, with as many decimals as give that one three digits („1,08",
 * „0,98", „3,85" „mld."), for „984 mil." beside „3,85 mld." reads as the larger. One that would read zero takes a digit more; where that is
 * not enough the whole row takes the next smaller unit, and there as many digits as it needs. The amount that also stands large `above` the
 * row is written from the three digits it has there, in the same unit with all of them: „6,05" beside „13,8".
 */
function rowOf(values: readonly number[], locale: ShareImageLocale): (value: number, above: boolean) => readonly [figure: string, unit: string | null] {
  const most = Number(Math.max(...values).toPrecision(3))
  const write = (part: number, options: Intl.NumberFormatOptions) => new Intl.NumberFormat(locale === 'en' ? 'en-GB' : 'ro-RO', options).format(part)
  const reads = (part: number, digits: number) => part === 0 || rounded(part, digits) > 0
  const from = SCALES.findIndex(({ of }) => most >= of)
  const digitsAt = (of: number) => Math.max(0, 3 - String(Math.trunc(most / of)).length)
  const { size, of } = SCALES.slice(from, from + 2).find((scale) => values.every((value) => reads(value / scale.of, digitsAt(scale.of) + 1))) ?? SCALES[from + 1]!
  const digits = digitsAt(of)
  return (value, above) => {
    if (value === 0) return ['0', null]
    const part = (above && size !== null ? Number(value.toPrecision(3)) : value) / of
    const least = above && part >= 1 ? Math.max(digits, decimalsOf(part)) : digits
    const enough = [least, digits + 1].find((count) => reads(part, count))
    const figure = enough === undefined ? write(part, { maximumSignificantDigits: 1 }) : write(rounded(part, enough), { minimumFractionDigits: enough, maximumFractionDigits: enough })
    return [figure, size === null ? null : SIZES[locale][size].short]
  }
}

/** One period of a card's columns: its short label, its amount, the full label of one that is not over, and whether the card's figure is its (else the last's). */
type Period = { readonly label: string; readonly value: number | null; readonly unfinished?: string | null; readonly own?: boolean }

/** A card's columns, from zero, from the first period with an amount; none when there are fewer than two to compare, or one is negative. */
export function columnsOf(periods: readonly Period[], locale: ShareImageLocale, currency: ShareCurrency): readonly Column[] {
  const from = periods.findIndex(({ value }) => value !== null)
  const known = periods.flatMap(({ value }) => (value === null ? [] : [value]))
  if (known.length < 2 || Math.max(...known) <= 0 || known.some((value) => value < 0)) return []
  // Below a million whole and in full, each by itself.
  const inRow = Math.round(Math.max(...known)) < 1e6 ? (value: number) => [cardAmount(value, locale, currency).figure, null] as const : rowOf(known, locale)
  const owned = periods.findIndex(({ own }) => own)
  const above = owned < 0 ? periods.length - 1 : owned
  return periods.slice(from).map(({ label, value, unfinished, own }, index) => {
    if (value === null) return { label, value, amount: locale === 'ro' ? 'fără date' : 'no data' }
    // The currency is said once, by the first column.
    const amount = [...inRow(value, from + index === above), index === 0 ? cardAmount(value, locale, currency).currency : null].filter(Boolean).join(NB)
    return { label, value, amount, ...(unfinished ? { unfinished } : {}), ...(own ? { own } : {}) }
  })
}
