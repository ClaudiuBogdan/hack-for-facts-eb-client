type UrlStateCodec = typeof import('./url-state-codec')
let codec: UrlStateCodec | undefined

export function installUrlStateCodec(module: UrlStateCodec) {
  codec = module
}

/**
 * Search values that travel compressed in the address (src/lib/url-state-codec.ts). Inside the app a route's search
 * keeps the value under its own key; the address carries it compressed under a short one. The router's codec
 * (src/lib/router-search-codec.ts) packs on writing and unpacks on reading, so routes, schemas and link builders
 * never see the compressed form. To compress another route's value, add a row.
 *
 * The router's codec does not know the route, so both keys of a row are the app's alone: no other route may use them.
 */
export interface CompressedSearchKey {
  /** The key the app reads and writes: an object value under it is compressed. */
  readonly key: string
  /** The key the address carries the compressed value under. */
  readonly packedKey: string
  /** The pages whose shared links are rewritten with the value compressed (src/lib/shareable-url.ts). */
  readonly path: RegExp
}

/** The chart page keeps its whole chart in the address: 28 KB as JSON for 100 entities, about 2 KB compressed. */
export const COMPRESSED_SEARCH_KEYS: readonly CompressedSearchKey[] = [{ key: 'chart', packedKey: 'z', path: /^\/charts\/[^/]+\/?$/ }]

/**
 * The same value is compressed once: a chart list builds several links from each chart on every render. Keyed by
 * the JSON text, not the object, so a value changed in place is never written from a stale token.
 */
const encoded = new Map<string, string>()
const ENCODED_KEPT = 32

function encodeOnce(value: Record<string, unknown>): string {
  const json = JSON.stringify(value)
  const cached = encoded.get(json)
  if (cached !== undefined) return cached
  if (!codec) throw new Error('URL codec unavailable')
  const token = codec.encodeUrlState(value)
  if (encoded.size >= ENCODED_KEPT) encoded.delete(encoded.keys().next().value as string)
  encoded.set(json, token)
  return token
}

const isPlainObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)

/** Swaps one entry of a search for another, in the same place, so a written address keeps its order. */
function swapEntry(search: Record<string, unknown>, from: string, to: string, value: unknown, drop: string): Record<string, unknown> {
  const result: Record<string, unknown> = {}
  for (const [key, current] of Object.entries(search)) {
    if (key === from) result[to] = value
    else if (key !== drop) result[key] = current
  }
  return result
}

/**
 * A search read from an address, with each compressed value back under its own key.
 * - A value written in full (a link from before compression) is read as it is; a stray token beside it is dropped.
 * - A token that cannot be read, or that holds something other than an object, stays as it came: the route shows
 *   the link as damaged (see the chart page's route).
 */
export function unpackSearch(search: Record<string, unknown>, keys: readonly CompressedSearchKey[] = COMPRESSED_SEARCH_KEYS): Record<string, unknown> {
  let result = search
  for (const { key, packedKey } of keys) {
    const token = result[packedKey]
    if (token === undefined) continue
    if (isPlainObject(result[key])) {
      const { [packedKey]: _stray, ...kept } = result
      result = kept
      continue
    }
    let value: unknown
    try {
      value = codec?.isUrlStateToken(token) ? codec.decodeUrlState(token) : undefined
    } catch {
      value = undefined
    }
    if (isPlainObject(value)) result = swapEntry(result, packedKey, key, value, key)
  }
  return result
}

/**
 * A search to write to an address, with each object value compressed under its short key. A token still in the
 * search was one that could not be read (a readable one is unpacked): it is written back as it came, in the value's
 * place, and the value the schema filled in beside it is not written, so the address of a damaged link stays put.
 */
export function packSearch(search: Record<string, unknown>, keys: readonly CompressedSearchKey[] = COMPRESSED_SEARCH_KEYS): Record<string, unknown> {
  let result = search
  for (const { key, packedKey } of keys) {
    const value = result[key]
    if (!isPlainObject(value)) continue
    if (result[packedKey] !== undefined) {
      result = swapEntry(result, key, packedKey, result[packedKey], packedKey)
      continue
    }
    let token: string
    try {
      token = encodeOnce(value)
    } catch {
      // Too big to compress: written as before (JSON), which the app reads but the server may not.
      continue
    }
    result = swapEntry(result, key, packedKey, token, packedKey)
  }
  return result
}
