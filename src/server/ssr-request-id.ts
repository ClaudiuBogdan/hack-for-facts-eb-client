import { randomUUID } from 'node:crypto'
import { IncomingMessage } from 'node:http'

// Nitro and the SSR bundle may load separate module instances. Share only the
// local symbol on this one Node request. Never read a caller's ID or emit it in HTML.
const key = Symbol.for('transparenta.ssr.request-id')
type Marked = IncomingMessage & { [key]?: string }

export function webRequestId(req: Marked): string {
  return req[key] ??= randomUUID()
}

export function renderRequestId(request: Request): string | undefined {
  const req = (request as Request & { runtime?: { node?: { req?: unknown } } }).runtime?.node?.req
  return req instanceof IncomingMessage ? webRequestId(req) : undefined
}
