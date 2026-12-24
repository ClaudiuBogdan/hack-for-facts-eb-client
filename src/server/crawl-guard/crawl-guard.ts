/**
 * Keeps crawlers off a non-production deployment (Chronos dev), whose pages
 * read a shared ClickHouse that crawler traffic saturates.
 *
 * Two runtime switches, read from the server's environment at startup:
 * - `ROBOTS_DISALLOW_ALL="true"`, set only in `k8s/overlays/chronos-dev/configmap-patch.yaml`:
 *   `/robots.txt` (GET and HEAD) disallows everything and names no sitemap, and every response carries
 *   `X-Robots-Tag: noindex, nofollow`.
 * - `REQUEST_UA_LOG="true"`: one stdout line per request the app answers, with the method,
 *   path, status, duration and user agent, so impolite crawlers can be named, and `md` on an answer that is Markdown.
 *   No IP, query string or cookies, and tokens and personal codes redacted from the path.
 *   On in dev (DEV-CRAWL-001) and, since 5 December 2026 (owner via root), in production
 *   (`k8s/overlays/chronos-prod/deployment.yaml`).
 *
 * Only the exact string "true" turns a switch on. With both unset nothing here
 * runs: `public/robots.txt` stays a static file and every response is the
 * app's own. Production sets the log alone, so its robots.txt and headers stay
 * the app's.
 */
import { headerOnNodeResponses } from '../node-response-header'

export type CrawlGuard = {
  readonly disallowAll: boolean
  readonly uaLog: boolean
}

export type FetchHandler = (request: Request) => Response | Promise<Response>

export const NOINDEX_HEADER = 'X-Robots-Tag'
export const NOINDEX_VALUE = 'noindex, nofollow'
export const DISALLOW_ALL_ROBOTS_TXT = 'User-agent: *\nDisallow: /\n'

export function crawlGuardOf(
  env: Readonly<Record<string, string | undefined>>,
): CrawlGuard {
  return {
    disallowAll: env.ROBOTS_DISALLOW_ALL === 'true',
    uaLog: env.REQUEST_UA_LOG === 'true',
  }
}

export const isGuardOn = (guard: CrawlGuard): boolean =>
  guard.disallowAll || guard.uaLog

const pathOf = (url: string): string =>
  URL.canParse(url, 'http://localhost')
    ? new URL(url, 'http://localhost').pathname
    : '(unparsed)'

/**
 * The path as Nitro's static handler resolves it (decoded, without trailing
 * slashes), so `/robots.txt/` or `/%72obots.txt` cannot reach the public file.
 */
function staticPathOf(url: string): string {
  const path = pathOf(url).replace(/\/+$/u, '') || '/'
  try {
    return decodeURIComponent(path)
  } catch {
    return path
  }
}

/**
 * Routes whose rest authorises something (`/unsubscribe/$token`), names a private link (`/share/$code`) or can name a
 * user (`/admin/campaigns/$key/users/$userId`: a Clerk id, which can hold no digit and so pass the segment rule).
 */
const SECRET_PATHS = ['/unsubscribe/', '/share/', '/admin/']

/**
 * A segment that could be a token rather than a slug or an id: long and holding a digit, or just long. Or one that could
 * hold a personal code (PRJ-DMHY, owner 1 Dec 2026): a run of 11 or more digits, more than any company code (CUI, 10)
 * has, which every valid CNP (13 digits) is. Or a user's Clerk id (`user_…`), which can hold no digit, wherever it
 * stands (a stale `/ro/admin/…/users/user_…` link too). Segments are read decoded, so an encoded code (`%31%38…`)
 * counts too.
 */
const OPAQUE_SEGMENT = (segment: string) =>
  (segment.length >= 20 && /\d/u.test(segment)) || segment.length >= 40 || /\d{11}/u.test(segment) || /^user_[0-9a-z]{8,}$/iu.test(segment)

const decodedOf = (segment: string): string => {
  try {
    return decodeURIComponent(segment)
  } catch {
    return segment
  }
}

/**
 * The path to log, read as the router reads it (decoded, any case): a secret
 * route's rest, and any segment that could be a token, redacted.
 */
export function loggablePathOf(url: string): string {
  const segments = pathOf(url).split('/').map(decodedOf)
  const decoded = segments.join('/').replace(/\/{2,}/gu, '/')
  const secret = SECRET_PATHS.find((prefix) => decoded.toLowerCase().startsWith(prefix))
  if (secret) return `${secret}:redacted`
  return segments.map((segment) => (OPAQUE_SEGMENT(segment) ? ':redacted' : encodeURI(segment))).join('/')
}

function disallowAllRobots(method: string): Response {
  return new Response(method === 'HEAD' ? null : DISALLOW_ALL_ROBOTS_TXT, {
    status: 200,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Content-Length': String(DISALLOW_ALL_ROBOTS_TXT.length),
    },
  })
}

/** The response with the noindex header; a response whose headers are immutable is copied. */
function withNoindex(response: Response): Response {
  try {
    response.headers.set(NOINDEX_HEADER, NOINDEX_VALUE)
    return response
  } catch {
    const copy = new Response(response.body, response)
    copy.headers.set(NOINDEX_HEADER, NOINDEX_VALUE)
    return copy
  }
}

export type UaLogInput = {
  readonly method: string
  readonly url: string
  readonly status: number
  readonly durationMs: number
  readonly userAgent: string | null
  /** The answer's own content type; null when it has none. */
  readonly contentType?: string | null
}

const MARKDOWN_TYPE = /^text\/markdown\s*(?:;|$)/iu

/**
 * The path alone, tokens redacted: the query string can carry search terms or tokens, and some paths do.
 *
 * `md: true` marks an answer that went out as Markdown, so that these can be counted before more are written. It is
 * read from the answer, never from what the request asked for: a path without `.md` beside it is a page served by
 * `Accept`. It cannot see an answer that Cloudflare gave from its cache, which never reaches this server: only `.md`
 * addresses and files can be cached there, so their count is a lower bound.
 */
export function uaLogLineOf(input: UaLogInput): string {
  return JSON.stringify({
    msg: 'request',
    method: input.method,
    path: loggablePathOf(input.url),
    status: input.status,
    ms: Math.round(input.durationMs),
    ua: input.userAgent ?? '',
    ...(MARKDOWN_TYPE.test(input.contentType ?? '') ? { md: true } : {}),
  })
}

/**
 * The server's fetch handler under the guard. It sits in front of everything
 * Nitro serves, static files included, so `/robots.txt` is answered here
 * before `public/` is consulted, and every response gets the header and the
 * log line. Off, it returns the handler itself.
 */
export function guardedFetch(
  guard: CrawlGuard,
  handler: FetchHandler,
  log: (line: string) => void,
  now: () => number = () => performance.now(),
  onError: (error: unknown, request: Request) => void = () => {},
): FetchHandler {
  if (!isGuardOn(guard)) return handler
  const logged = (request: Request, response: Response, started: number) => {
    if (!guard.uaLog) return
    log(
      uaLogLineOf({
        method: request.method,
        url: request.url,
        status: response.status,
        durationMs: now() - started,
        userAgent: request.headers.get('user-agent'),
        contentType: response.headers.get('content-type'),
      }),
    )
  }
  return async (request) => {
    const started = now()
    const robots =
      guard.disallowAll &&
      (request.method === 'GET' || request.method === 'HEAD') &&
      staticPathOf(request.url) === '/robots.txt'
    let response: Response
    try {
      response = robots ? disallowAllRobots(request.method) : await handler(request)
    } catch (error) {
      // A rejection past H3's own error handling: the Node adapter would leave it unanswered, so it is reported and answered here.
      try {
        onError(error, request)
      } catch {
        // Reporting must not keep the 500 from going out.
      }
      response = new Response(null, { status: 500 })
    }
    const guarded = guard.disallowAll ? withNoindex(response) : response
    logged(request, guarded, started)
    return guarded
  }
}

/** The error names a stderr line may carry: the built-in ones. Any other is said `Error`: a thrower can set a name to anything. */
const ERROR_NAMES = new Set(['Error', 'TypeError', 'RangeError', 'ReferenceError', 'SyntaxError', 'URIError', 'EvalError', 'AggregateError', 'AbortError', 'TimeoutError'])

/** The name read once (a getter can answer differently twice); one that cannot be read is said `Error`. */
function errorNameOf(error: unknown): string {
  try {
    if (!(error instanceof Error)) return typeof error
    const name: unknown = error.name
    return typeof name === 'string' && ERROR_NAMES.has(name) ? name : 'Error'
  } catch {
    return 'Error'
  }
}

/**
 * The stderr line for a rejection that escaped the app: the error's built-in
 * name and the loggable path, nothing else. Not its message nor its stack:
 * whoever threw the error wrote those (a library's frames included), and they
 * can quote a request's values (a search value, a URL with its query).
 */
export function rejectionLineOf(error: unknown, url: string): string {
  return `crawl-guard: unanswered rejection ${errorNameOf(error)} on ${loggablePathOf(url)}`
}

/**
 * Every response Node's HTTP/1 server writes carries the noindex header (`headerOnNodeResponses`: also Node's own
 * answers, which no `Response` of the app's passes through). Installed only with `ROBOTS_DISALLOW_ALL` on; returns the
 * uninstall.
 */
export function noindexNodeResponses(prototype: Parameters<typeof headerOnNodeResponses>[0]): () => void {
  return headerOnNodeResponses(prototype, NOINDEX_HEADER, NOINDEX_VALUE)
}

export const currentCrawlGuard = (): CrawlGuard =>
  crawlGuardOf(typeof process === 'undefined' ? {} : process.env)
