import type { ShareImageLocale } from './types'

/** English only for one `lang=en`, as the page reads its own address: a repeated `lang` is no language (Romanian). */
export function imageLocale(search: URLSearchParams): ShareImageLocale {
  const lang = search.getAll('lang')
  return lang.length === 1 && lang[0] === 'en' ? 'en' : 'ro'
}
