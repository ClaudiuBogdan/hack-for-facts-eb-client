import { isAuthRequired } from './auth-required'
import { prepareApiRequest, resolveApiRequest, type ApiRequest } from './request-credentials'

/**
 * Public queries start immediately. If the API identifies a gated read, repeat it
 * once with the signed-in visitor's bearer. Multi-operation documents containing a
 * mutation or subscription are excluded even when their first operation is a query.
 */
export async function withGraphQLPaging<T>(
  url: string,
  init: RequestInit,
  document: string,
  auth: 'public' | 'gated' | 'skip',
  read: (request: ApiRequest) => Promise<T>,
): Promise<T> {
  if (auth === 'gated') return read(await resolveApiRequest(url, init, true))
  const request = prepareApiRequest(url, init)
  try {
    return await read(request)
  } catch (error) {
    if (auth === 'skip' || typeof window === 'undefined' || !isAuthRequired(error) ||
      /\b(?:mutation|subscription)\b/u.test(document)) throw error
    init.signal?.throwIfAborted()
    const gated = await resolveApiRequest(url, init, true)
    if (!new Headers(gated.init.headers).has('authorization')) throw error
    return read(gated)
  }
}
