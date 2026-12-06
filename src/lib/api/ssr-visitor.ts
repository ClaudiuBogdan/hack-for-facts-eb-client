// Installed by the server entry. Browser requests rely on the edge's own address.
let visitorFor: ((url: string) => string | null | undefined) | undefined

export function installSsrVisitor(reader: (url: string) => string | null | undefined): void {
  visitorFor = reader
}

export function withSsrVisitor(url: string, init: RequestInit): RequestInit {
  const address = visitorFor?.(url)
  if (address === undefined) return init
  const headers = new Headers(init.headers)
  headers.delete('x-forwarded-for')
  headers.delete('x-real-ip')
  if (address === null) headers.delete('cf-connecting-ip')
  else headers.set('cf-connecting-ip', address)
  return { ...init, headers, redirect: init.redirect === 'manual' ? 'manual' : 'error' }
}

/** For public REST reads that do not use the authenticated request builder. */
export function fetchPublicApi(url: string, init: RequestInit): Promise<Response> {
  return fetch(url, withSsrVisitor(url, init))
}
