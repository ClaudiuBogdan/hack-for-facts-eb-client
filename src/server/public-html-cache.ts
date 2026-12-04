import { HTML_CACHE_CANDIDATE } from '@/lib/http-cache'
import policy from '../../config/cloudflare-public-html.json'

const PREFERENCE_NAMES = Object.keys(policy.preferences)

/** Keep the render and its content negotiation on the same origin policy. */
export function getPublicHtmlCacheMode(request: Request, mode: string | undefined): 'true' | 'homepage' | undefined {
  if ((mode === 'true' || mode === 'homepage') && canSharePublicHtml(request, mode === 'homepage')) return mode
  return undefined
}

/** Checked before the origin renders, and before lookup by the paired Cloudflare Cache Rules. */
export function canSharePublicHtml(request: Request, homepageOnly = false): boolean {
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.search || !policy.paths.includes(url.pathname)) return false
  const headers = request.headers
  if (homepageOnly && (url.hostname !== policy.productionHomepage.hostname ||
      url.pathname !== policy.productionHomepage.path || headers.has('cookie'))) return false
  if (policy.bypassHeaders.some(name => headers.has(name))) return false
  // Only an ordinary HTML navigation or the default fetch Accept. Exclude negotiated representations.
  const accept = (headers.get('accept') ?? '*/*').toLowerCase()
  if (accept !== '*/*' && (!accept.startsWith('text/html') || accept.includes('text/markdown'))) return false
  const cookie = headers.get('cookie') ?? ''
  return !PREFERENCE_NAMES.some(name => cookie.includes(name))
}

/** Clear the nomination on every response. Only the configured CDN sees a positive TTL. */
export function finalizePublicHtml(response: Response, canonical: boolean, homepageOnly = false): Response {
  if (!response.headers.has(HTML_CACHE_CANDIDATE)) return response
  const headers = new Headers(response.headers)
  headers.delete(HTML_CACHE_CANDIDATE)
  const vary = headers.get('vary')?.split(',') ?? []
  if (canonical && response.status === 200 && !headers.has('set-cookie') && !headers.has('location') &&
      !headers.has('retry-after') && headers.get('content-type')?.toLowerCase().startsWith('text/html') &&
      headers.get('cache-control') === 'private, no-store' && headers.get('cdn-cache-control') === 'no-store' &&
      vary.every(name => name.trim().toLowerCase() === 'accept-encoding')) {
    const ttl = 'public, max-age=300, must-revalidate'
    headers.set('Cloudflare-CDN-Cache-Control', homepageOnly ? `${ttl}, stale-if-error=0` : ttl)
  }
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers })
}
