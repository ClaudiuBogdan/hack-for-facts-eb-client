import { COMPRESSED_SEARCH_KEYS } from '@/lib/compressed-search'
import { parseAppSearch, stringifyAppSearch } from '@/lib/router-search-codec'

/**
 * The address to share for a page: the same address with its big search values compressed (see
 * src/lib/compressed-search.ts), so a link opens wherever it is pasted and a short link stores less. Copied as it is
 * when the reader has no account, and the target of the short link when they are signed in.
 *
 * Only an address that carries a listed value is rewritten; every other one comes back exactly as given.
 */
export function shareableUrl(href: string): string {
  let url: URL
  try {
    url = new URL(href)
  } catch {
    return href
  }
  const params = url.searchParams
  if (!COMPRESSED_SEARCH_KEYS.some(({ key, path }) => path.test(url.pathname) && params.has(key))) return href
  return `${url.origin}${url.pathname}${stringifyAppSearch(parseAppSearch(url.search))}${url.hash}`
}
