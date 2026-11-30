import { decodeUrlState } from '../../src/lib/url-state-codec'

/**
 * The chart a chart page's address carries: compressed under `z` (src/lib/url-state-codec.ts), or, in a link
 * written before compression, as JSON under `chart`.
 */
export function chartFromAddress(href: string): any {
  const params = new URL(href).searchParams
  const token = params.get('z')
  if (token !== null) return decodeUrlState(token)
  const json = params.get('chart')
  if (json === null) throw new Error(`No chart in ${href.slice(0, 120)}`)
  return JSON.parse(json)
}

/** A chart page's address for a chart, compressed as the app writes it. */
export { encodeUrlState as encodeChartState } from '../../src/lib/url-state-codec'
