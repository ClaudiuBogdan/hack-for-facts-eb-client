import { createFileRoute, redirect } from '@tanstack/react-router'

/**
 * `/studies/<path>` lands on the same path under `/studii` (`/studies` →
 * `/studii`, `/studies/<slug>/metodologie` → `/studii/<slug>/metodologie`), its
 * query kept: the English address a reader may guess, redirected permanently
 * to the section's one canonical address (owner, 7 December 2026).
 *
 * The target is built from the encoded path (`location.href`), never from the
 * decoded `_splat`: an encoded `/`, `?` or `#` inside a segment stays data.
 */
export function studiesAliasTarget(location: { readonly href: string; readonly searchStr: string }): string {
  const encodedPath = location.href.split(/[?#]/u)[0] ?? ''
  // The route matched, so the first segment is the alias in whatever spelling (`/studies`, `/STUDIES`, `/stud%69es`).
  const rest = encodedPath.replace(/^\/[^/]*/u, '')
  // An empty rest (`/studies`, `/studies/`) goes to `/studii` itself, never `/studii/`.
  return `/studii${rest === '/' ? '' : rest}${location.searchStr}`
}

export const Route = createFileRoute('/studies/$')({
  beforeLoad: ({ location }) => {
    throw redirect({ href: studiesAliasTarget(location), replace: true, statusCode: 301 })
  },
})
