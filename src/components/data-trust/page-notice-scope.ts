/**
 * Which notice a path shows, for the one `PageNotice` in the app shell: one per
 * section (the path's first segment), so dismissing it on `/procurement` also
 * covers `/procurement/…`. Null where there is no data to verify.
 */
const NO_NOTICE = new Set([
  // The landing page (owner, 24 November 2026).
  '',
  // The map page (owner, 25 November 2026).
  'map',
  // Studies: a published study is verified and edition-dated, and a draft shows its own draft band (owner, 8 December 2026).
  'studii',
  // The Christmas campaign's page: an invented company, labelled so, with no figure to verify.
  'mos-craciun',
  // Legal, account and utility pages.
  'privacy', 'terms', 'cookie-policy', 'cookies', 'sign-in', 'sign-up', 'settings', 'unsubscribe', 'alerts', 'share',
  // Internal: admin, local prototypes, the error test page.
  'admin', 'development', 'test-error',
])

/** `/ro/…` and `/en/…` belong to the section after the language. */
const LANGUAGE = new Set(['ro', 'en'])

export function pageNoticeScope(pathname: string): string | null {
  const segments = pathname.toLowerCase().split('/').filter(Boolean)
  const offset = LANGUAGE.has(segments[0] ?? '') ? 1 : 0
  const section = segments[offset] ?? ''
  if (section === 'maps' && segments[offset + 1] === 'public') return null
  // The page that puts a group together: a list of names, no figure (owner, 23 December 2026). A group has its codes after it.
  if (section === 'entities' && segments[offset + 1] === 'group' && segments.length === offset + 2) return null
  if (NO_NOTICE.has(section)) return null
  const id = section.replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
  return id || null
}
