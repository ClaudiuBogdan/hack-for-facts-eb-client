import type { ShareImageLocale } from './types'

export function imageLocale(search: URLSearchParams): ShareImageLocale {
  return search.get('lang') === 'en' ? 'en' : 'ro'
}
