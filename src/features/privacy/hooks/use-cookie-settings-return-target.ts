import { useHydrated, useLocation } from '@tanstack/react-router'
import { cookieSettingsReturn, inboundCookieSettingsReturn } from '../lib/cookie-settings-return'

/**
 * Where the settings page sends the reader back to. The history state exists only in the browser, so it is read once
 * the page has hydrated: read before, a reload's state would draw a way back the server's HTML lacks.
 */
export function useCookieSettingsReturnTarget(): string | undefined {
  const location = useLocation()
  const hydrated = useHydrated()
  return hydrated ? cookieSettingsReturn(location) : inboundCookieSettingsReturn(location)
}
