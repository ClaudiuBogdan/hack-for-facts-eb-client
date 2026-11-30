import { Inflate, deflateSync } from 'fflate'

/**
 * Any JSON value written for an address: compressed with raw DEFLATE, in base64url, behind a version prefix, and
 * read back. Used for search values too big for a link (see src/lib/compressed-search.ts): the chart page keeps its
 * whole chart in its address, and as JSON a chart opened from /entity-analytics with 100 entities made a 28 KB
 * address that the server refuses (431 past 16 KiB of request headers). Compressed, it takes about 2 KB.
 *
 * Synchronous, because the router reads and writes addresses synchronously. Raw DEFLATE is the format of the
 * browser's `CompressionStream('deflate-raw')` and of `node:zlib`'s `deflateRawSync`, so a token written by either
 * reads here, and the other way round.
 */

const PREFIX = 'v1.'

/** Longer than any address the server reads: a token this long cannot have come from a working link. */
const MAX_TOKEN_CHARS = 64 * 1024

/** A value for an address is tens of kilobytes at most; this stops a crafted token from being expanded in memory. */
const MAX_JSON_BYTES = 1024 * 1024

function toBase64Url(bytes: Uint8Array): string {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function fromBase64Url(value: string): Uint8Array {
  if (!value || /[^A-Za-z0-9_-]/.test(value) || value.length % 4 === 1) throw new Error('The token is not base64url')
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/')
  return Uint8Array.from(atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, '=')), (char) => char.charCodeAt(0))
}

/** Input is fed in slices this small, so the output of each (at most ~1,000 times larger) is checked as it comes. */
const INFLATE_SLICE = 256

/** Expands raw DEFLATE, stopping as soon as the output passes `MAX_JSON_BYTES`. */
function boundedInflate(bytes: Uint8Array): Uint8Array {
  const parts: Uint8Array[] = []
  let total = 0
  const inflater = new Inflate((chunk) => {
    total += chunk.length
    if (total > MAX_JSON_BYTES) throw new Error('The token expands past 1 MiB')
    parts.push(chunk)
  })
  for (let start = 0; start < bytes.length; start += INFLATE_SLICE) {
    const end = Math.min(start + INFLATE_SLICE, bytes.length)
    inflater.push(bytes.subarray(start, end), end === bytes.length)
  }
  const out = new Uint8Array(total)
  let offset = 0
  for (const part of parts) {
    out.set(part, offset)
    offset += part.length
  }
  return out
}

/** A token of address-safe characters (`v1.` then base64url) for a JSON-serialisable value. */
export function encodeUrlState(value: unknown): string {
  const json = JSON.stringify(value)
  if (json === undefined) throw new Error('The value cannot be written as JSON')
  const bytes = new TextEncoder().encode(json)
  // What the reader would refuse is never written.
  if (bytes.length > MAX_JSON_BYTES) throw new Error('The value is past 1 MiB of JSON')
  const token = PREFIX + toBase64Url(deflateSync(bytes, { level: 9 }))
  if (token.length > MAX_TOKEN_CHARS) throw new Error('The token is past 64 KiB')
  return token
}

/** Whether a value has the shape of a token this codec writes (it may still fail to decode). */
export const isUrlStateToken = (value: unknown): value is string => typeof value === 'string' && value.startsWith(PREFIX)

/**
 * The value a token carries, as unknown JSON: the caller validates it (a route's search schema does).
 * Throws for a token of another version, a damaged or cut-off token, or one that expands past 1 MiB.
 */
export function decodeUrlState(token: string): unknown {
  if (token.length > MAX_TOKEN_CHARS || !token.startsWith(PREFIX)) throw new Error('Not a token of this version')
  const json = new TextDecoder('utf-8', { fatal: true }).decode(boundedInflate(fromBase64Url(token.slice(PREFIX.length))))
  return JSON.parse(json)
}
