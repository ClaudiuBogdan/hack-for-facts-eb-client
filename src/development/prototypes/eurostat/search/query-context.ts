import { HOME } from '../chart/math'
import { countryName } from '../labels'

/** What a query asks for, apart from the country and the year it names. */
export interface QueryContext {
  /** The words to search for. The whole query when nothing else would be left. */
  readonly text: string
  /** The same for the indicators, without a country or a year still being typed: „șomaj 202" keeps its chart. */
  readonly metricText: string
  /** Romania's name, when the query has it beside a subject; else empty. */
  readonly country: string
  /** The years set apart from the subject. */
  readonly years: readonly number[]
  /** The year to open a chart in. Two different years ask for no single one. */
  readonly year?: number
}

const COUNTRIES = ['romania', 'romaniei'] as const
const YEAR = /^(?:19|20)\d{2}$/u
const YEAR_START = /^(?:19?|20?|(?:19|20)\d)$/u
/** Words that only tie the context to the subject: „șomaj în România din 2024". */
const LINKS = new Set(['in', 'din', 'pentru', 'anul'])

const plain = (word: string): string =>
  word
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/^[^a-z0-9]+|[^a-z0-9]+$/gu, '')

const isCountry = (key: string): boolean => COUNTRIES.some((name) => name === key)
const isUnfinished = (key: string): boolean =>
  YEAR_START.test(key) || COUNTRIES.some((name) => name.startsWith(key))

/**
 * Sets apart „România" and a year, which no indicator has in its name. Only whole words count, so a dataset code
 * that contains a year stays as typed.
 */
export function readQuery(query: string): QueryContext {
  const words = query
    .split(/\s+/u)
    .map((word) => ({ word, key: plain(word) }))
    .filter(({ key }) => key)
  const subject = words.filter(({ key }) => !isCountry(key) && !YEAR.test(key) && !LINKS.has(key))
  const years = [...new Set(words.filter(({ key }) => YEAR.test(key)).map(({ key }) => Number(key)))]
  const hasCountry = words.some(({ key }) => isCountry(key))
  const hasContext = subject.length > 0 && (hasCountry || years.length > 0)

  const join = (kept: typeof words) => kept.map(({ word }) => word).join(' ')
  const text = hasContext ? join(subject) : query
  const last = subject[subject.length - 1]
  const isTyping = subject.length > 1 && last === words[words.length - 1] && !/\s$/u.test(query)
  const metricText = isTyping && isUnfinished(last.key) ? join(subject.slice(0, -1)) : text
  if (!hasContext) return { text, metricText, country: '', years: [] }

  return {
    text,
    metricText,
    country: hasCountry ? countryName(HOME) : '',
    years,
    year: years.length === 1 ? years[0] : undefined,
  }
}
