import { sanitizeRedirect } from './safe-redirect'

declare module '@tanstack/history' {
  interface HistoryState {
    /** Where `/cookies` sends the reader back to: set by `CookieSettingsLink`, never written into an address. */
    readonly cookiesReturn?: string
  }
}

export type CookieSettingsLocation = {
  readonly pathname: string
  readonly searchStr?: string
  readonly search?: unknown
  readonly state?: { readonly cookiesReturn?: unknown }
}

/** The `?redirect=` an old inbound link to `/cookies` carries, validated again where it is read. */
export function inboundCookieSettingsReturn(location: CookieSettingsLocation): string | undefined {
  const search = (location.search ?? {}) as { readonly redirect?: unknown }
  return sanitizeRedirect(search.redirect)
}

/** The way back `/cookies` already has: an old inbound `?redirect=` first, else the navigation's history state. */
export function cookieSettingsReturn(location: CookieSettingsLocation): string | undefined {
  return inboundCookieSettingsReturn(location) ?? sanitizeRedirect(location.state?.cookiesReturn)
}
