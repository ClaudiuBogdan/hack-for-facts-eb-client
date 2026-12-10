// Installed by the server entry. Browser requests rely on the edge's own address.
type Attribution = { address: string | null; id: string | undefined }
let visitorFor: ((url: string) => Attribution | undefined) | undefined

export function installSsrVisitor(reader: (url: string) => Attribution | undefined): void {
  visitorFor = reader
}

export function withSsrVisitor(url: string, init: RequestInit): RequestInit {
  const attribution = visitorFor?.(url)
  if (attribution === undefined) return init
  const { address, id } = attribution
  const headers = new Headers(init.headers)
  headers.delete('x-forwarded-for')
  headers.delete('x-real-ip')
  headers.delete('x-transparenta-ssr-id')
  if (id && init.method?.toUpperCase() === 'POST') headers.set('x-transparenta-ssr-id', id)
  if (address === null) headers.delete('cf-connecting-ip')
  else headers.set('cf-connecting-ip', address)
  return { ...init, headers, redirect: init.redirect === 'manual' ? 'manual' : 'error' }
}

/** For public REST reads that do not use the authenticated request builder. */
export function fetchPublicApi(url: string, init: RequestInit): Promise<Response> {
  return fetch(url, withSsrVisitor(url, init))
}
