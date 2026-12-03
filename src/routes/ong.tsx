import { createFileRoute, redirect } from '@tanstack/react-router'

/**
 * `/ong`, the Romanian word readers type for the NGOs (owner, 3 December
 * 2026), is the NGOs' front door, `/ngos`: a permanent redirect that keeps the
 * address's query (the site's own keys among them). Straight to `/ngos`, not
 * the index route's `/ngos/`, which the site would redirect once more.
 */
export const Route = createFileRoute('/ong')({
  beforeLoad: ({ location }) => {
    throw redirect({ href: `/ngos${location.searchStr ?? ''}`, replace: true, statusCode: 301 })
  },
})
