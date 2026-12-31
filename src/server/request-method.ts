import { BACKEND_PROXY_PREFIX, GRAPHQL_API_PATH } from '@/lib/api/request-credentials'

/** Pages, pictures and files are read; two routes take more. A route with another method is added here (`request-method.test.ts` asks for every handler). */
function methodsOf(pathname: string): readonly string[] {
  // As the router compares them: in any case, with or without a slash at the end.
  const path = pathname.toLowerCase()
  if (path.replace(/\/$/u, '') === GRAPHQL_API_PATH) return ['POST']
  if (path.startsWith(`${BACKEND_PROXY_PREFIX}/`)) return ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE']
  return ['GET', 'HEAD']
}

/**
 * The answer to a request the address does not take, or null for one that goes on to the router: a 405 that names the
 * methods the address takes, and the same list for `OPTIONS`. An address nothing is at gets the same answer: only the
 * router knows which exist. `/_serverFn/` is the framework's own prefix for server functions; the site has none
 * (`scripts/validate-build-output.mjs`), so nothing is there.
 */
export function refuseRequest(request: Request): Response | null {
  const { pathname } = new URL(request.url)
  if (pathname.startsWith('/_serverFn/')) return new Response(null, { status: 404, headers: { 'cache-control': 'no-store' } })
  const methods = methodsOf(pathname)
  if (methods.includes(request.method)) return null
  return new Response(null, {
    status: request.method === 'OPTIONS' ? 204 : 405,
    headers: { allow: [...methods, 'OPTIONS'].join(', '), 'cache-control': 'no-store' },
  })
}
