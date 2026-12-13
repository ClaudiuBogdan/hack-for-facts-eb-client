import { quietChunkLoad } from './quiet-chunk-load'
import { COMPRESSED_SEARCH_KEYS } from './compressed-search'

/** The router parses a URL synchronously. Prepare a direct or short link before the router sees it,
 * including legacy JSON links which it rewrites compressed, and the new-chart redirect. */
export async function prepareChartLink({ pathname, search }: { readonly pathname: string; readonly search: string }) {
  const params = new URLSearchParams(search)
  if (COMPRESSED_SEARCH_KEYS.some(({ path, key, packedKey }) => path.test(pathname) || params.has(key) || params.has(packedKey))) {
    // An unavailable codec leaves the token in place for the damaged-link notice.
    // Hydration and the rest of the page can still proceed.
    await quietChunkLoad(() => import('./install-url-state-codec'))
  }
}
