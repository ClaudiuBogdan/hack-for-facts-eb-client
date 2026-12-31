import type { ReactNode } from 'react'
import { Link, useLocation } from '@tanstack/react-router'
import { useLinkLanguage } from '@/lib/hooks/use-link-language'
import { cookieSettingsReturn } from '../lib/cookie-settings-return'
import { isCookieSettingsPath, sanitizeRedirect } from '../lib/safe-redirect'

/**
 * The link to the cookie settings, for the footer and the consent card. Its address is `/cookies`, with the reader's
 * language and nothing else, on the server and in the browser: a crawler following it from any page reaches the one settings page, never a
 * `/cookies?redirect=<that page>` of its own (gsc-duplicates-20261207). The way back travels in the navigation's
 * history state, sanitized as an address would be (same origin, no personal code, never the settings page itself).
 * On the settings page the link keeps the way back the page already has, so it never nests.
 */
export function CookieSettingsLink({ className, children }: { readonly className?: string; readonly children: ReactNode }) {
  const language = useLinkLanguage()
  const location = useLocation()
  const returnTo = isCookieSettingsPath(location.pathname)
    ? cookieSettingsReturn(location)
    : sanitizeRedirect(`${location.pathname}${location.searchStr ?? ''}`)
  return (
    <Link to="/cookies" search={language} state={returnTo ? { cookiesReturn: returnTo } : undefined} className={className}>
      {children}
    </Link>
  )
}
