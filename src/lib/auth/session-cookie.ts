import { suffixFor } from './session-hint'

const SESSION_COOKIE = '__session'
const SESSION_JWT = /^[\w-]+\.[\w-]+\.[\w-]+$/u

/** Keep only this app's Clerk session when passing credentials to the API. */
export async function clerkSessionCookie(header: string | null, publishableKey?: string): Promise<string | null> {
  if (!header?.includes(SESSION_COOKIE)) return null
  const suffix = publishableKey ? await suffixFor(publishableKey) : null
  const cookies = new Map<string, string | null>()
  for (const part of header.split(';')) {
    const separator = part.indexOf('=')
    if (separator === -1) continue
    const name = part.slice(0, separator).trim()
    const value = part.slice(separator + 1).trim()
    cookies.set(name, cookies.has(name) ? null : value)
  }

  const suffixName = suffix ? `_${suffix}` : ''
  const hasInstanceCookies = suffixName !== '' && (cookies.has(SESSION_COOKIE + suffixName) || cookies.has('__client_uat' + suffixName))
  const selectedSuffix = hasInstanceCookies ? suffixName : ''
  const state = cookies.get('__client_uat' + selectedSuffix)
  const token = cookies.get(SESSION_COOKIE + selectedSuffix)
  return state !== '0' && state !== null && token && SESSION_JWT.test(token) ? `${SESSION_COOKIE}=${token}` : null
}
