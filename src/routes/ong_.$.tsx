import { createFileRoute, redirect } from '@tanstack/react-router'

/**
 * `/ong/<path>` lands on the same path under `/ngos` (`/ong/123` → `/ngos/123`,
 * `/ong/registry` → `/ngos/registry`), its query kept: a permanent redirect,
 * like `/ong` itself (owner, 3 December 2026).
 */
export const Route = createFileRoute('/ong_/$')({
  beforeLoad: ({ params, location }) => {
    const rest = (params as { readonly _splat?: string })._splat ?? ''
    // This route also answers `/ong` and `/ong/` (an empty rest): those go to `/ngos` itself, never `/ngos/`, which the
    // site would redirect once more.
    throw redirect({ href: `${rest ? `/ngos/${rest}` : '/ngos'}${location.searchStr ?? ''}`, replace: true, statusCode: 301 })
  },
})
