const DEFAULT_STATUS = 200

/**
 * The status the HTML response should carry.
 *
 * The router has its own status for the page: 200, 404 for a not-found match,
 * 500 for an errored one. A loader that has something to say about it — the
 * entity page serving its shell past the SSR deadline as a 503 — sets it on
 * the response, and TanStack Start lets that one win always. The server entry
 * asks here instead: the loader's status counts only when the router itself
 * has nothing more specific than a plain 200.
 */
export function resolveSsrResponseStatus(params: {
  readonly routerStatus: number
  readonly responseStatus: number
}): number {
  const { routerStatus, responseStatus } = params
  if (routerStatus !== DEFAULT_STATUS) {
    return routerStatus
  }

  return responseStatus
}
