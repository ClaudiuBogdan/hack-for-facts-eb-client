/**
 * One header on every response Node's HTTP/1 server writes through `ServerResponse`, also those written outside the
 * app's fetch handler (Node's own 417 for `Expect`, the adapter's 500 on a failed stream), which no `Response` of the
 * app's passes through. Not covered: the 400 Node's parser writes straight to the socket for a malformed request, and
 * HTTP/2, which this server does not speak.
 *
 * Used by the crawl guard's noindex (Chronos dev only) and the TDM reservation (everywhere). Installs stack: each wraps
 * the `writeHead` it found. A header the response already carries, in any case, is kept and not doubled.
 */

type WriteHead = (this: NodeResponse, statusCode: number, ...rest: unknown[]) => unknown

/** The part of Node's `http.ServerResponse` the header needs. */
export interface NodeResponse {
  hasHeader(name: string): boolean
  setHeader(name: string, value: string): unknown
}

function rawHeadersHave(headers: unknown, name: string): boolean {
  const lower = name.toLowerCase()
  if (Array.isArray(headers)) {
    return Array.isArray(headers[0])
      ? (headers as unknown[][]).some((pair) => String(pair[0]).toLowerCase() === lower)
      : headers.some((value, index) => index % 2 === 0 && String(value).toLowerCase() === lower)
  }
  return headers !== null && typeof headers === 'object' && Object.keys(headers).some((key) => key.toLowerCase() === lower)
}

/** Installs the header on `prototype.writeHead` (Node's `ServerResponse.prototype`); returns the uninstall. */
export function headerOnNodeResponses(prototype: { writeHead: WriteHead }, name: string, value: string): () => void {
  const original = prototype.writeHead
  prototype.writeHead = function (this: NodeResponse, statusCode: number, ...rest: unknown[]) {
    const at = rest.findIndex((arg) => typeof arg === 'object' && arg !== null)
    const headers = at === -1 ? undefined : rest[at]
    if (this.hasHeader(name) || rawHeadersHave(headers, name)) return original.call(this, statusCode, ...rest)
    if (at === -1) {
      this.setHeader(name, value)
      return original.call(this, statusCode, ...rest)
    }
    // A copy: the caller's headers may be frozen, or shared.
    const tagged = Array.isArray(headers)
      ? Array.isArray(headers[0])
        ? [...(headers as unknown[][]), [name, value]]
        : [...headers, name, value]
      : { ...(headers as Record<string, unknown>), [name]: value }
    const args = [...rest]
    args[at] = tagged
    return original.call(this, statusCode, ...args)
  }
  return () => {
    prototype.writeHead = original
  }
}
