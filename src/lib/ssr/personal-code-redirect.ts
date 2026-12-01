import { holdsValidCnp } from '@/lib/privacy/cnp'

/**
 * No cache keeps a redirect whose target holds a valid CNP (owner, 1 Dec 2026, after the Astra review): a canonical
 * 301 (`/companies/RO160796?ref=<CNP>`) or the router's trailing-slash 307 (`/companies/<CNP>/`) leaves before any
 * route's headers apply, so it would otherwise go out with none and a CDN could store the code. Only a valid CNP
 * (`isValidCnp`, the API's rule) counts; any other redirect is returned as it was.
 */
export function uncachedWhenLocationHoldsCnp(response: Response): Response {
  const location = response.headers.get('location')
  if (response.status < 300 || response.status >= 400 || !location || !holdsValidCnp(location)) return response
  const headers = new Headers(response.headers)
  headers.set('cache-control', 'no-store')
  headers.set('cdn-cache-control', 'no-store')
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers })
}
