import { env } from '@/config/env'
import { clerkSessionCookie } from '@/lib/auth/session-cookie'

const LOCAL_API_ORIGIN = 'http://127.0.0.1:3001'

type ConfigSource = Readonly<Record<string, unknown>>

/** The server's own environment, read per request: what the deployment sets, never baked into the image. */
export function runtimeConfig(): ConfigSource {
  return typeof process === 'undefined' ? {} : process.env
}

/**
 * Resolve the upstream API origin.
 *
 * The server's runtime configuration comes first. `import.meta.env` is
 * inlined at build time, and the image is built without env files, so in a
 * deployment it holds no API origin — only local development puts one there.
 * At runtime: an explicit proxy target, then the private `INTERNAL_API_URL`
 * that server rendering also uses, then the public `VITE_API_URL`; then the
 * build-time values.
 *
 * Three ways this used to break, all of which looked identical to the client
 * (an unexplained failure with no `errors[]`):
 *  - an env var set to `""` or `"   "` — present, so `??` accepted it, then
 *    `new URL('')` threw. Values are trimmed and blanks are treated as unset.
 *  - a value that is not a URL at all — same throw. It now falls back rather
 *    than taking the route down.
 *  - a target equal to THIS route's own origin — the handler would fetch
 *    itself, recursively, until the request died. Same-origin targets are
 *    refused, and so is the local fallback when the app itself is served on it
 *    (which would just be a slower loop).
 */
export function getBackendProxyTarget(
  requestUrl: string,
  runtime: ConfigSource = runtimeConfig(),
  build: ConfigSource = import.meta.env,
): string | null {
  const configuredTarget = [
    runtime.VITE_API_PROXY_TARGET,
    runtime.INTERNAL_API_URL,
    runtime.VITE_API_URL,
    build.VITE_API_PROXY_TARGET,
    build.VITE_API_URL,
  ]
    .map((value) => (typeof value === 'string' ? value.trim() : ''))
    .find((value) => value.length > 0)

  const requestOrigin = safeOrigin(requestUrl)
  const configuredOrigin = configuredTarget
    ? safeOrigin(configuredTarget)
    : null

  // A same-origin target would send this server route back into itself forever.
  // Local development serves the API on 3001 and the client on 3000.
  if (configuredOrigin && configuredOrigin !== requestOrigin) {
    return configuredOrigin
  }

  // No usable configuration. The local API port is the intended default — but
  // only when it is not this app's own origin, or we have just rebuilt the loop.
  return LOCAL_API_ORIGIN === requestOrigin ? null : LOCAL_API_ORIGIN
}

function safeOrigin(value: string): string | null {
  try {
    const url = new URL(value)
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.origin : null
  } catch {
    return null
  }
}


/** Browsers may attach a session only to requests from this web origin. */
export function acceptsBrowserSession(request: Request, origin = new URL(request.url).origin): boolean {
  const site = request.headers.get('sec-fetch-site')
  const source = request.headers.get('origin')
  if (site !== null && site !== 'same-origin' && site !== 'none') return false
  if (source !== null) return source === origin
  return site === 'same-origin' || request.method === 'GET' || request.method === 'HEAD'
}

export function proxySessionCookie(request: Request): Promise<string | null> {
  const key = env.VITE_CLERK_PUBLISHABLE_KEY
  return key ? clerkSessionCookie(request.headers.get('cookie'), key) : Promise.resolve(null)
}
